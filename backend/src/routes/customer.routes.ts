import { Router } from 'express';
import { body, param, query } from 'express-validator';
import prisma from '../utils/prisma';
import { asyncHandler, ApiError } from '../utils/asyncHandler';
import { validate } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// GET /customers?search=&status=&type=&page=&limit=
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { search, status, type } = req.query as Record<string, string>;
    const page = Math.max(parseInt((req.query.page as string) || '1', 10), 1);
    const limit = Math.min(Math.max(parseInt((req.query.limit as string) || '20', 10), 1), 100);

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { mobile: { contains: search } },
        { email: { contains: search, mode: 'insensitive' } },
        { businessName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) where.status = status;
    if (type) where.customerType = type;

    const [total, customers] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    res.json({
      success: true,
      data: customers,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  })
);

// GET /customers/:id
router.get(
  '/:id',
  param('id').isUUID(),
  validate,
  asyncHandler(async (req, res) => {
    const customer = await prisma.customer.findUnique({
      where: { id: req.params.id },
      include: { followUps: { orderBy: { createdAt: 'desc' } }, challans: true },
    });
    if (!customer) throw new ApiError(404, 'Customer not found');
    res.json({ success: true, data: customer });
  })
);

// POST /customers
router.post(
  '/',
  requireRole('ADMIN', 'SALES'),
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('mobile').notEmpty().withMessage('Mobile number is required'),
    body('email').optional().isEmail(),
    body('customerType').optional().isIn(['RETAIL', 'WHOLESALE', 'DISTRIBUTOR']),
    body('status').optional().isIn(['LEAD', 'ACTIVE', 'INACTIVE']),
  ],
  validate,
  asyncHandler(async (req, res) => {
    const { name, mobile, email, businessName, gstNumber, customerType, address, status, followUpDate, notes } = req.body;
    const customer = await prisma.customer.create({
      data: {
        name,
        mobile,
        email,
        businessName,
        gstNumber,
        customerType,
        address,
        status,
        followUpDate: followUpDate ? new Date(followUpDate) : null,
        notes,
        createdById: req.user!.id,
      },
    });
    res.status(201).json({ success: true, data: customer });
  })
);

// PUT /customers/:id
router.put(
  '/:id',
  requireRole('ADMIN', 'SALES'),
  param('id').isUUID(),
  validate,
  asyncHandler(async (req, res) => {
    const { name, mobile, email, businessName, gstNumber, customerType, address, status, followUpDate, notes } = req.body;
    const customer = await prisma.customer.update({
      where: { id: req.params.id },
      data: {
        name,
        mobile,
        email,
        businessName,
        gstNumber,
        customerType,
        address,
        status,
        followUpDate: followUpDate ? new Date(followUpDate) : undefined,
        notes,
      },
    });
    res.json({ success: true, data: customer });
  })
);

// POST /customers/:id/follow-ups
router.post(
  '/:id/follow-ups',
  requireRole('ADMIN', 'SALES'),
  [param('id').isUUID(), body('note').notEmpty().withMessage('Note is required')],
  validate,
  asyncHandler(async (req, res) => {
    const followUp = await prisma.followUp.create({
      data: {
        customerId: req.params.id,
        note: req.body.note,
        createdById: req.user!.id,
      },
    });
    res.status(201).json({ success: true, data: followUp });
  })
);

export default router;
