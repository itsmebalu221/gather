import { Prisma, PrismaClient } from '@prisma/client';
export const db = new PrismaClient();
export type Tx = Prisma.TransactionClient;
export async function transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(fn, {
        isolationLevel: 'Serializable',
        maxWait: 10000,
        timeout: 15000,
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2034' && attempt < 4)
        continue;
      throw e;
    }
  }
}

export async function connectRuntimeDatabase() {
  await db.$connect();
  if (process.env.NODE_ENV === 'production') {
    const [role] = await db.$queryRaw<
      { rolsuper: boolean; rolcreatedb: boolean; rolcreaterole: boolean }[]
    >`SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user`;
    if (role.rolsuper || role.rolcreatedb || role.rolcreaterole)
      throw new Error('Use the least-privilege runtime database role in production.');
  }
}
