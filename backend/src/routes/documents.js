import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { adminOnly, canAccessCar } from '../middleware/auth.js';
import { audit, amountField, forbiddenNotFound } from '../lib.js';
import { presentDocument } from '../services/documentHistory.js';
const router = Router();
const schema = z.object({
  status: z.enum(['WITHDRAWING', 'COMPLETED']),
  customerName: z.string().trim().min(1).max(200),
  customerPhone: z.string().trim().min(1).max(30),
  destinationProvince: z.string().trim().min(1).max(100),
  cost: amountField,
  note: z.string().trim().max(3000).optional().nullable(),
}).strict();
const withEvents = { events: { orderBy: { createdAt: 'desc' } } };
const carSelect = { car: { select: { id: true, plate: true, brand: true, model: true, status: true } } };
function missingHistoryTable(error) {
  const message = String(error?.message || '');
  return error?.code === 'P2021' || /VehicleDocumentEvent|Unknown field `events`|vehicleDocumentEvent/.test(message);
}
async function remember(record, userId) {
  if (!record || typeof prisma.vehicleDocumentEvent?.create !== 'function') return;
  try {
    await prisma.vehicleDocumentEvent.create({
      data: {
        documentId: record.id,
        carId: record.carId,
        status: record.status,
        customerName: record.customerName,
        customerPhone: record.customerPhone,
        destinationProvince: record.destinationProvince,
        cost: record.cost,
        note: record.note,
        createdById: userId,
      },
    });
  } catch (error) {
    if (!missingHistoryTable(error)) throw error;
  }
}

router.get('/', async (req, res, next) => {
  try {
    const where = req.user.role === 'ADMIN' ? {} : { car: { assignments: { some: { employeeId: req.user.id } } } };
    const rows = await prisma.vehicleDocument.findMany({ where, include: carSelect, orderBy: { updatedAt: 'desc' } });
    res.json(rows.map((row) => presentDocument(row, { hideCost: req.user.role !== 'ADMIN' })));
  } catch (e) { next(e); }
});

router.get('/cars/:carId', async (req, res, next) => {
  try {
    if (!await canAccessCar(req.user, req.params.carId)) return forbiddenNotFound(res);
    let record;
    try {
      record = await prisma.vehicleDocument.findUnique({ where: { carId: req.params.carId }, include: withEvents });
    } catch (error) {
      if (!missingHistoryTable(error)) throw error;
      record = await prisma.vehicleDocument.findUnique({ where: { carId: req.params.carId } });
      if (record) record = { ...record, events: [] };
    }
    res.json(presentDocument(record, { hideCost: req.user.role !== 'ADMIN' && !!record }));
  } catch (e) { next(e); }
});

router.put('/cars/:carId', adminOnly, async (req, res, next) => {
  try {
    const d = schema.parse(req.body);
    const car = await prisma.car.findUnique({ where: { id: req.params.carId }, select: { id: true } });
    if (!car) return forbiddenNotFound(res);
    const out = await prisma.$transaction(async (tx) => {
      const old = await tx.vehicleDocument.findUnique({ where: { carId: car.id }, select: { completedAt: true, status: true } });
      const data = { ...d, completedAt: d.status === 'COMPLETED' ? (old?.completedAt || new Date()) : null };
      const record = await tx.vehicleDocument.upsert({
        where: { carId: car.id },
        create: { ...data, carId: car.id, createdById: req.user.id },
        update: data,
      });
      await audit(tx, req.user.id, old ? 'DOCUMENT_UPDATED' : 'DOCUMENT_CREATED', car.id, { status: d.status, cost: d.cost, destinationProvince: d.destinationProvince });
      return record;
    });
    await remember(out, req.user.id);
    let saved = out;
    try {
      saved = await prisma.vehicleDocument.findUnique({ where: { id: out.id }, include: withEvents });
    } catch (error) {
      if (!missingHistoryTable(error)) throw error;
      saved = { ...out, events: [] };
    }
    res.json(presentDocument(saved));
  } catch (e) { next(e); }
});

router.delete('/cars/:carId', adminOnly, async (req, res, next) => {
  try {
    const record = await prisma.vehicleDocument.findUnique({ where: { carId: req.params.carId } });
    if (!record) return forbiddenNotFound(res);
    await prisma.$transaction(async (tx) => {
      await tx.vehicleDocument.delete({ where: { id: record.id } });
      await audit(tx, req.user.id, 'DOCUMENT_DELETED', record.carId, { cost: Number(record.cost) });
    });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

export default router;
