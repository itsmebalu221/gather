import { z } from 'zod';
export const httpUrl = z.url({ protocol: /^https?$/ });
export const money = z
  .string()
  .regex(/^\d{1,9}(\.\d{1,2})?$/, 'Enter a valid amount with up to two decimals.');
export const timezone = z.string().refine((x) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: x });
    return true;
  } catch {
    return false;
  }
}, 'Choose a valid timezone.');
export const ticketSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    description: z.string().max(500).default(''),
    price: money,
    currency: z.literal('INR').default('INR'),
    quantity: z.coerce.number().int().min(1).max(1000000),
    minPurchase: z.coerce.number().int().min(1).max(100).default(1),
    maxPurchase: z.coerce.number().int().min(1).max(100).default(10),
    salesStart: z.iso.datetime().nullable().optional(),
    salesEnd: z.iso.datetime().nullable().optional(),
    perAttendeeLimit: z.coerce.number().int().min(1).max(100).default(1),
    perAccountLimit: z.coerce.number().int().min(1).max(1000).default(20),
    visible: z.boolean().default(true),
  })
  .refine((x) => x.maxPurchase >= x.minPurchase, 'Maximum purchase must be at least the minimum.')
  .refine(
    (x) => !x.salesStart || !x.salesEnd || new Date(x.salesEnd) > new Date(x.salesStart),
    'Sales must end after they begin.',
  )
  .refine(
    (x) => Number(x.price) === 0 || Number(x.price) >= 1,
    'Paid tickets must cost at least INR 1.',
  );
export const questionSchema = z
  .object({
    id: z.string().optional(),
    label: z.string().trim().min(1).max(150),
    type: z.enum(['text', 'select', 'checkbox']).default('text'),
    required: z.boolean().default(false),
    options: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  })
  .refine(
    (x) => x.type !== 'select' || x.options.length > 0,
    'Choice questions need at least one option.',
  );
export const sessionSchema = z.object({
  title: z.string().min(1).max(150),
  speaker: z.string().max(100).optional(),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
});
export const eventSchema = z
  .object({
    title: z.string().trim().min(3).max(180),
    description: z.string().min(20).max(30000),
    summary: z.string().max(280).default(''),
    categoryId: z.string().optional(),
    tags: z.array(z.string().max(40)).max(10).default([]),
    visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']).default('PUBLIC'),
    startAt: z.iso.datetime(),
    endAt: z.iso.datetime(),
    registrationDeadline: z.iso.datetime().optional(),
    timezone: timezone.default('Asia/Kolkata'),
    capacity: z.coerce.number().int().min(1).max(1000000),
    requiresApproval: z.boolean().default(false),
    contactEmail: z.email().optional(),
    policy: z
      .string()
      .min(10)
      .max(5000)
      .default('Contact the organizer for cancellation and refund requests.'),
    theme: z.enum(['sage', 'violet', 'peach', 'blue', 'ink']).default('sage'),
    venue: z.object({
      mode: z.enum(['PHYSICAL', 'ONLINE', 'HYBRID']).default('PHYSICAL'),
      name: z.string().min(2).max(150),
      city: z.string().max(100),
      address: z.string().max(500).optional(),
      meetingUrl: httpUrl.optional(),
    }),
    ticket: ticketSchema.optional(),
    fields: z.array(questionSchema).max(20).default([]),
    schedules: z.array(sessionSchema).max(100).default([]),
  })
  .refine(
    (x) =>
      x.schedules.every(
        (s) =>
          new Date(s.endAt) > new Date(s.startAt) &&
          new Date(s.startAt) >= new Date(x.startAt) &&
          new Date(s.endAt) <= new Date(x.endAt),
      ),
    {
      message: 'Sessions must fall within the event and end after they start.',
      path: ['schedules'],
    },
  )
  .refine((x) => new Date(x.endAt) > new Date(x.startAt), {
    message: 'End time must be after start time.',
    path: ['endAt'],
  })
  .refine((x) => !x.registrationDeadline || new Date(x.registrationDeadline) <= new Date(x.endAt), {
    message: 'Registration deadline must be before the event ends.',
    path: ['registrationDeadline'],
  });
export const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 70);
