import { storage } from './storage.js';
import { Router, raw } from 'express';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { db, transaction } from '../../core/db.js';
import { assert, ok, param } from '../../core/http.js';
import { permit, TenantRepository, audit } from '../../core/tenant.js';
import { feature } from '../../core/entitlements.js';
export const fileRouter = Router({ mergeParams: true });
fileRouter.post(
  '/files',
  permit('event.update'),
  raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }),
  async (req, res) => {
    const ctx = req.tenant!,
      eventId = typeof req.query.eventId === 'string' ? req.query.eventId : undefined;
    assert(
      Buffer.isBuffer(req.body) && req.body.length,
      422,
      'INVALID_IMAGE',
      'Upload a PNG, JPEG, or WebP image smaller than 5 MB.',
    );
    const bytes = req.body as Buffer;
    const raster =
      bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
      (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP');
    assert(raster, 422, 'INVALID_IMAGE', 'Only actual PNG, JPEG, and WebP images are accepted.');
    if (eventId) await new TenantRepository(ctx).event(eventId);
    else
      assert(
        ctx.permissions.includes('settings.manage'),
        403,
        'FORBIDDEN',
        'Organization settings access is required.',
      );
    await feature(ctx.organizationId, eventId ? 'events' : 'branding');
    let image: Buffer;
    try {
      image = await sharp(req.body, { limitInputPixels: 16000000, failOn: 'warning' })
        .rotate()
        .resize({ width: 2400, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      assert(false, 422, 'INVALID_IMAGE', 'The image is invalid or exceeds the pixel limit.');
    }
    const storageKey = `${ctx.organizationId}/${crypto.randomUUID()}.webp`;
    await storage.put(storageKey, image!);
    let file;
    try {
      file = await transaction(async (tx) => {
        const row = await tx.uploadedFile.create({
          data: {
            organizationId: ctx.organizationId,
            storageKey,
            filename: (req.get('x-file-name') || 'image.webp')
              .replace(/[^a-zA-Z0-9._ -]/g, '')
              .slice(0, 120),
            mimeType: 'image/webp',
            bytes: image!.length,
            uploadedBy: ctx.userId,
          },
        });
        const url = `/api/v1/media/${row.id}`;
        if (eventId)
          await tx.event.update({
            where: { id_organizationId: { id: eventId, organizationId: ctx.organizationId } },
            data: { coverImage: url },
          });
        else
          await tx.organization.update({ where: { id: ctx.organizationId }, data: { logo: url } });
        await audit(tx, ctx, 'file.uploaded', 'UploadedFile', row.id);
        return { id: row.id, url };
      });
    } catch (error) {
      await storage.remove(storageKey).catch(() => {});
      throw error;
    }
    res.status(201);
    ok(res, file);
  },
);
fileRouter.get('/files/:id', permit('event.view'), async (req, res) => {
  const file = await db.uploadedFile.findFirst({
    where: { id: param(req, 'id'), organizationId: req.tenant!.organizationId },
  });
  assert(file, 404, 'NOT_FOUND', 'File not found.');
  res
    .set('Cache-Control', 'private, no-store')
    .type(file.mimeType)
    .send(await storage.get(file.storageKey));
});
export const mediaRouter = Router();
mediaRouter.get('/:id', async (req, res) => {
  const id = param(req, 'id'),
    url = `/api/v1/media/${id}`;
  const file = await db.uploadedFile.findUnique({ where: { id } });
  assert(file, 404, 'NOT_FOUND', 'File not found.');
  const [event, org] = await Promise.all([
    db.event.findFirst({
      where: {
        coverImage: url,
        organizationId: file.organizationId,
        visibility: 'PUBLIC',
        organization: { status: 'ACTIVE' },
        status: {
          in: ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED'],
        },
      },
    }),
    db.organization.findFirst({ where: { id: file.organizationId, logo: url, status: 'ACTIVE' } }),
  ]);
  assert(event || org, 404, 'NOT_FOUND', 'File not found.');
  res
    .set('Cache-Control', 'no-store')
    .type(file.mimeType)
    .send(await storage.get(file.storageKey));
});
