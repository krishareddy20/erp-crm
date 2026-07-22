import { Router } from 'express';
import { body, param } from 'express-validator';
import prisma from '../utils/prisma';
import { asyncHandler, ApiError } from '../utils/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';
import type { Product } from '@prisma/client';

const router = Router();
router.use(requireAuth);

// GET /products?search=&category=&lowStock=true&page=&limit=
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search, category, lowStock } = req.query as Record<string, string>;
    const page = Math.max(parseInt((req.query.page as string) || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt((req.query.limit as string) || '20', 10), 1), 100);

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (category) where.category = category;

    let products = await prisma.product.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { name: 'asc' },
    });

    if (lowStock === 'true') {
      products = products.filter((p: Product) => p.currentStock <= p.minStock);
    }

    const total = await prisma.product.count({ where });

    res.json({ success: true, data: products, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  })
);

// GET /products/:id
router.get(
  '/:id',
  param('id').isUUID(),
  validate,
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { stockMovements: { orderBy: { createdAt: 'desc' }, take: 50 } },
    });
    if (!product) throw new ApiError(404, 'Product not found');
    res.json({ success: true, data: product });
  })
);

// POST /products
router.post(
  '/',
  requireRole('ADMIN', 'WAREHOUSE'),
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('sku').notEmpty().withMessage('SKU is required'),
    body('unitPrice').isFloat({ min: 0 }).withMessage('Unit price must be a positive number'),
    body('currentStock').optional().isInt({ min: 0 }),
    body('minStock').optional().isInt({ min: 0 }),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, sku, category, unitPrice, currentStock, minStock, location } = req.body;
    const product = await prisma.product.create({
      data: {
        name,
        sku,
        category,
        unitPrice,
        currentStock: currentStock ?? 0,
        minStock: minStock ?? 0,
        location,
      },
    });

    // Log the initial stock as an IN movement if non-zero, for a full audit trail
    if (product.currentStock > 0) {
      await prisma.stockMovement.create({
        data: {
          productId: product.id,
          quantity: product.currentStock,
          movementType: 'IN',
          reason: 'Initial stock on product creation',
          createdById: req.user!.id,
        },
      });
    }

    res.status(201).json({ success: true, data: product });
  })
);

// PUT /products/:id
router.put(
  '/:id',
  requireRole('ADMIN', 'WAREHOUSE'),
  param('id').isUUID(),
  validate,
  asyncHandler(async (req, res) => {
    const { name, sku, category, unitPrice, minStock, location } = req.body;
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { name, sku, category, unitPrice, minStock, location },
    });
    res.json({ success: true, data: product });
  })
);

// POST /products/:id/stock-movements  (manual IN/OUT adjustment, e.g. warehouse correction)
router.post(
  '/:id/stock-movements',
  requireRole('ADMIN', 'WAREHOUSE'),
  [
    param('id').isUUID(),
    body('quantity').isInt({ gt: 0 }).withMessage('Quantity must be a positive integer'),
    body('movementType').isIn(['IN', 'OUT']),
    body('reason').optional().isString(),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { quantity, movementType, reason } = req.body;

    const result = await prisma.$transaction(async (tx: any) => {
      const product = await tx.product.findUnique({ where: { id: req.params.id } });
      if (!product) throw new ApiError(404, 'Product not found');

      if (movementType === 'OUT' && product.currentStock < quantity) {
        throw new ApiError(400, `Insufficient stock. Available: ${product.currentStock}, requested: ${quantity}`);
      }

      const newStock = movementType === 'IN' ? product.currentStock + quantity : product.currentStock - quantity;

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { currentStock: newStock },
      });

      const movement = await tx.stockMovement.create({
        data: {
          productId: product.id,
          quantity,
          movementType,
          reason,
          createdById: req.user!.id,
        },
      });

      return { updated, movement };
    });

    res.status(201).json({ success: true, data: result });
  })
);

export default router;
