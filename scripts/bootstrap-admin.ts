import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { z } from 'zod';
const input = z
  .object({
    BOOTSTRAP_ADMIN_EMAIL: z.email().transform((s) => s.toLowerCase()),
    BOOTSTRAP_ADMIN_NAME: z.string().min(2),
    BOOTSTRAP_ADMIN_PASSWORD: z.string().min(16).max(128),
  })
  .parse(process.env);
const db = new PrismaClient();
try {
  if (await db.user.findUnique({ where: { email: input.BOOTSTRAP_ADMIN_EMAIL } }))
    throw new Error(
      'This account already exists. Bootstrap does not upgrade or overwrite existing accounts.',
    );
  const passwordHash = await argon2.hash(input.BOOTSTRAP_ADMIN_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.BOOTSTRAP_ADMIN_EMAIL,
        name: input.BOOTSTRAP_ADMIN_NAME,
        passwordHash,
        emailVerifiedAt: new Date(),
        isSuperAdmin: true,
      },
    });
    await tx.activityLog.create({
      data: { actorId: user.id, action: 'admin.bootstrapped', entity: 'User', entityId: user.id },
    });
  });
  console.log(
    'Initial platform administrator created. Remove the bootstrap password from the process environment.',
  );
} finally {
  await db.$disconnect();
}
