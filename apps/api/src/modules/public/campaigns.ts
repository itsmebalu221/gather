import { Router } from 'express';
import { z } from 'zod';
import { db, transaction } from '../../core/db.js';
import { ok } from '../../core/http.js';
export const campaignSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,80}$/),
    name: z.string().trim().min(2).max(100),
    theme: z.enum([
      'evergreen',
      'new-year',
      'christmas',
      'diwali',
      'holi',
      'music',
      'tech',
      'college',
    ]),
    title: z.string().trim().min(3).max(90),
    description: z.string().max(180),
    ctaLabel: z.string().min(2).max(35).default('Explore events'),
    ctaHref: z
      .string()
      .max(250)
      .regex(/^\/(events(?:[/?][A-Za-z0-9_=&%+.,:/?-]*)?|pricing|organizations\/[a-z0-9-]+)$/)
      .refine((value) => {
        try {
          const path = decodeURIComponent(value.split('?')[0]);
          return /^\/(events(?:\/[a-z0-9-]+)?|pricing|organizations\/[a-z0-9-]+)$/.test(path);
        } catch {
          return false;
        }
      }, 'Choose a public Gather page.'),
    startsAt: z.iso.datetime(),
    endsAt: z.iso.datetime(),
    enabled: z.boolean().default(true),
    animation: z.boolean().default(false),
    priority: z.number().int().min(0).max(100).default(0),
  })
  .refine((c) => new Date(c.endsAt) > new Date(c.startsAt), 'Campaign must end after it starts.');
export const campaignCollection = z
  .object({ campaigns: z.array(campaignSchema).max(30) })
  .refine(
    (c) => new Set(c.campaigns.map((v) => v.id)).size === c.campaigns.length,
    'Campaign identifiers must be unique.',
  );
export function activeCampaign(campaigns: z.infer<typeof campaignSchema>[], now = new Date()) {
  return (
    campaigns
      .filter((c) => c.enabled && new Date(c.startsAt) <= now && new Date(c.endsAt) > now)
      .sort(
        (a, b) =>
          b.priority - a.priority ||
          new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime() ||
          a.id.localeCompare(b.id),
      )[0] || null
  );
}
export const appearanceRouter = Router(),
  adminCampaignRouter = Router();
appearanceRouter.get('/discovery-config', async (_req, res) => {
  const setting = await db.platformSetting.findUnique({ where: { key: 'discoveryCampaigns' } });
  const parsed = campaignCollection.safeParse(setting?.value || { campaigns: [] });
  ok(res, { campaign: activeCampaign(parsed.success ? parsed.data.campaigns : []) });
});
adminCampaignRouter.get('/campaigns', async (_req, res) => {
  const row = await db.platformSetting.findUnique({ where: { key: 'discoveryCampaigns' } });
  ok(res, campaignCollection.parse(row?.value || { campaigns: [] }));
});
adminCampaignRouter.put('/campaigns', async (req, res) => {
  const value = campaignCollection.parse(req.body);
  await transaction(async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: 'discoveryCampaigns' },
      create: { key: 'discoveryCampaigns', value },
      update: { value },
    });
    await tx.activityLog.create({
      data: {
        actorId: req.user!.id,
        action: 'admin.campaigns_updated',
        entity: 'PlatformSetting',
        entityId: 'discoveryCampaigns',
        metadata: { count: value.campaigns.length },
      },
    });
  });
  ok(res, value);
});
