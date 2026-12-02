import { Router } from 'express';
import { Readable } from 'node:stream';
import { prisma } from '../db.js';
import { accessibleCarIdSet, canAccessCar } from '../middleware/auth.js';
import { signedDeliveryUrl, signedMediaUrl } from '../services/cloudinary.js';
import { mediaVariant, parseMediaIds } from '../services/mediaDelivery.js';
import { forbiddenNotFound } from '../lib.js';
const router = Router();

function linkPayload(asset, variant) {
  return signedDeliveryUrl(asset.publicId, { resourceType: asset.resourceType || 'image', format: asset.format }, variant);
}

async function serve(req, res, asset, carId) {
  if (!asset || !await canAccessCar(req.user, carId)) return forbiddenNotFound(res);
  const url = signedMediaUrl(asset.publicId, asset.resourceType || 'image', asset.format);
  const upstream = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!upstream.ok || !upstream.body) return res.status(502).json({ message: 'Không thể tải ảnh/chứng từ từ Cloudinary.' });
  res.setHeader('Content-Type', asset.format === 'pdf' ? 'application/pdf' : asset.format === 'png' ? 'image/png' : asset.format === 'webp' ? 'image/webp' : 'image/jpeg');
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
}

router.get('/links', async (req, res, next) => {
  try {
    const ids = parseMediaIds(req.query.photos);
    const variant = mediaVariant(req.query.size);
    if (!ids.length) return res.json({ items: [] });
    const photos = await prisma.inspectionPhoto.findMany({
      where: { id: { in: ids } },
      select: { id: true, publicId: true, format: true, block: { select: { carId: true } } },
    });
    const allowed = await accessibleCarIdSet(req.user, photos.map((photo) => photo.block.carId));
    const items = photos.filter((photo) => allowed.has(photo.block.carId)).map((photo) => ({
      id: photo.id,
      ...linkPayload({ publicId: photo.publicId, format: photo.format, resourceType: 'image' }, variant),
    }));
    res.set('Cache-Control', 'private, no-store');
    res.json({ items });
  } catch (e) { next(e); }
});

router.get('/photos/:id/link', async (req, res, next) => {
  try {
    const photo = await prisma.inspectionPhoto.findUnique({
      where: { id: req.params.id },
      select: { id: true, publicId: true, format: true, block: { select: { carId: true } } },
    });
    if (!photo || !await canAccessCar(req.user, photo.block.carId)) return forbiddenNotFound(res);
    res.set('Cache-Control', 'private, no-store');
    res.json(linkPayload({ publicId: photo.publicId, format: photo.format, resourceType: 'image' }, mediaVariant(req.query.size)));
  } catch (e) { next(e); }
});

router.get('/photos/:id', async (req, res, next) => {
  try {
    const photo = await prisma.inspectionPhoto.findUnique({ where: { id: req.params.id }, include: { block: { select: { carId: true } } } });
    await serve(req, res, photo, photo?.block.carId);
  } catch (e) { next(e); }
});

router.get('/invoices/:id/link', async (req, res, next) => {
  try {
    const invoice = await prisma.maintenanceInvoice.findUnique({
      where: { id: req.params.id },
      select: { id: true, publicId: true, format: true, resourceType: true, record: { select: { carId: true, employeeId: true } } },
    });
    if (!invoice || (req.user.role !== 'ADMIN' && invoice.record.employeeId !== req.user.id)) return forbiddenNotFound(res);
    if (!await canAccessCar(req.user, invoice.record.carId)) return forbiddenNotFound(res);
    const variant = invoice.format === 'pdf' || invoice.resourceType === 'raw' ? 'file' : mediaVariant(req.query.size === 'thumb' ? 'thumb' : 'view');
    res.set('Cache-Control', 'private, no-store');
    res.json(linkPayload(invoice, variant));
  } catch (e) { next(e); }
});

router.get('/invoices/:id', async (req, res, next) => {
  try {
    const invoice = await prisma.maintenanceInvoice.findUnique({ where: { id: req.params.id }, include: { record: { select: { carId: true, employeeId: true } } } });
    if (invoice && req.user.role !== 'ADMIN' && invoice.record.employeeId !== req.user.id) return forbiddenNotFound(res);
    await serve(req, res, invoice, invoice?.record.carId);
  } catch (e) { next(e); }
});

export default router;
