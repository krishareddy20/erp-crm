import { Router } from 'express';
import { body, param } from 'express-validator';
import prisma from '../utils/prisma';
import { asyncHandler, ApiError } from '../utils/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';
import type { Product } from '@prisma/client';

const router = Router();
router.use(requireAuth);

// Generates a challan number like CH-2026-000123 based on count of existing challans
async function generateChallanNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.challan.count();
  const seq = (count + 1).toString().padStart(6, '0');
  return `CH-${year}-${seq}`;
}

// GET /challans?status=&customerId=&page=&limit=
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, customerId } = req.query as Record<string, string>;
    const page = Math.max(parseInt((req.query.page as string) || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt((req.query.limit as string) || '20', 10), 1), 100);

    const where: any = {};
    if (status) where.status = status;
    if (customerId) where.customerId = customerId;

    const [total, challans] = await Promise.all([
      prisma.challan.count({ where }),
      prisma.challan.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { customer: { select: { id: true, name: true, mobile: true } } },
      }),
    ]);

    res.json({ success: true, data: challans, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  })
);

// GET /challans/:id
router.get(
  '/:id',
  param('id').isUUID(),
  validate,
  asyncHandler(async (req, res) => {
    const challan = await prisma.challan.findUnique({
      where: { id: req.params.id },
      include: { customer: true, items: { include: { product: true } } },
    });
    if (!challan) throw new ApiError(404, 'Challan not found');
    res.json({ success: true, data: challan });
  })
);

// POST /challans  - create as Draft (no stock impact yet)
router.post(
  '/',
  requireRole('ADMIN', 'SALES'),
  [
    body('customerId').isUUID().withMessage('Valid customerId is required'),
    body('items').isArray({ min: 1 }).withMessage('At least one product line item is required'),
    body('items.*.productId').isUUID(),
    body('items.*.quantity').isInt({ gt: 0 }).withMessage('Quantity must be a positive integer'),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { customerId, items } = req.body as { customerId: string; items: { productId: string; quantity: number }[] };

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new ApiError(404, 'Customer not found');

    const productIds = items.map((i) => i.productId);
    const products = await prisma.product.findMany({ where: { id: { in: productIds } } });
    if (products.length !== productIds.length) {
      throw new ApiError(404, 'One or more products in the challan were not found');
    }

    const challanNumber = await generateChallanNumber();
    const totalQuantity = items.reduce((sum, i) => sum + i.quantity, 0);

    const challan = await prisma.challan.create({
      data: {
        challanNumber,
        customerId,
        totalQuantity,
        status: 'DRAFT',
        createdById: req.user!.id,
        items: {
          create: items.map((i) => {
            const product = products.find((p: Product) => p.id === i.productId)!;
            return {
              productId: product.id,
              productNameSnapshot: product.name,
              skuSnapshot: product.sku,
              unitPriceSnapshot: product.unitPrice,
              quantity: i.quantity,
            };
          }),
        },
      },
      include: { items: true, customer: true },
    });

    res.status(201).json({ success: true, data: challan });
  })
);

// POST /challans/:id/confirm - reduces stock atomically; fails if any product has insufficient stock
router.post(
  '/:id/confirm',
  requireRole('ADMIN', 'SALES', 'WAREHOUSE'),
  param('id').isUUID(),
  validate,
  asyncHandler(async (req, res) => {
    const challanId = req.params.id;

    const result = await prisma.$transaction(async (tx: any) => {
      const challan = await tx.challan.findUnique({ where: { id: challanId }, include: { items: true } });
      if (!challan) throw new ApiError(404, 'Challan not found');
      if (challan.status !== 'DRAFT') {
        throw new ApiError(400, `Only DRAFT challans can be confirmed. Current status: ${challan.status}`);
      }

      // Validate stock availability for every line item BEFORE mutating anything
      for (const item of challan.items) {
        const product = await tx.product.findUnique({ where: { id: item.productId } });
        if (!product) throw new ApiError(404, `Product ${item.skuSnapshot} no longer exists`);
        if (product.currentStock < item.quantity) {
          throw new ApiError(
            400,
            `Insufficient stock for "${product.name}" (SKU ${product.sku}). Available: ${product.currentStock}, required: ${item.quantity}`
          );
        }
      }

      // All checks passed - reduce stock and log movements
      for (const item of challan.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { currentStock: { decrement: item.quantity } },
        });
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            quantity: item.quantity,
            movementType: 'OUT',
            reason: `Sales challan ${challan.challanNumber} confirmed`,
            createdById: req.user!.id,
          },
        });
      }

      return tx.challan.update({
        where: { id: challanId },
        data: { status: 'CONFIRMED' },
        include: { items: true, customer: true },
      });
    });

    res.json({ success: true, data: result });
  })
);

// POST /challans/:id/cancel - if it was confirmed, restore stock; if draft, just mark cancelled
router.post(
  '/:id/cancel',
  requireRole('ADMIN', 'SALES'),
  param('id').isUUID(),
  validate,
  asyncHandler(async (req, res) => {
    const challanId = req.params.id;

    const result = await prisma.$transaction(async (tx: any) => {
      const challan = await tx.challan.findUnique({ where: { id: challanId }, include: { items: true } });
      if (!challan) throw new ApiError(404, 'Challan not found');
      if (challan.status === 'CANCELLED') throw new ApiError(400, 'Challan is already cancelled');

      if (challan.status === 'CONFIRMED') {
        // Reverse the stock deduction since goods are being returned to inventory
        for (const item of challan.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { currentStock: { increment: item.quantity } },
          });
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              quantity: item.quantity,
              movementType: 'IN',
              reason: `Sales challan ${challan.challanNumber} cancelled - stock reversed`,
              createdById: req.user!.id,
            },
          });
        }
      }

      return tx.challan.update({ where: { id: challanId }, data: { status: 'CANCELLED' } });
    });

    res.json({ success: true, data: result });
  })
);

export default router;
