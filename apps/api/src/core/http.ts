import type { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import pino from 'pino';
export const logger = pino({
  redact: [
    'req.headers.cookie',
    'req.headers.authorization',
    'password',
    'token',
    'secret',
    'body',
  ],
});
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function assert(
  condition: unknown,
  status: number,
  code: string,
  message: string,
): asserts condition {
  if (!condition) throw new AppError(status, code, message);
}
export const ok = (res: Response, data: unknown, meta?: unknown) =>
  res.json({ data, ...(meta ? { meta } : {}) });
export const param = (req: Request, key: string) => String(req.params[key] || '');
export const pagination = (req: Request) => {
  const page = Math.min(100000, Math.max(1, Math.floor(Number(req.query.page)) || 1)),
    limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit)) || 25));
  return { page, limit, skip: (page - 1) * limit };
};
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  if (err instanceof ZodError)
    return res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Please check the highlighted fields.',
        details: err.flatten(),
      },
    });
  if (err instanceof AppError)
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002')
      return res
        .status(409)
        .json({ error: { code: 'CONFLICT', message: 'This record already exists.' } });
    if (err.code === 'P2025')
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Record not found.' } });
  }
  if (
    err &&
    typeof err === 'object' &&
    'status' in err &&
    [400, 413, 415].includes(Number(err.status))
  )
    return res.status(Number(err.status)).json({
      error: {
        code: 'INVALID_REQUEST',
        message:
          Number(err.status) === 413
            ? 'The request exceeds the allowed size.'
            : 'The request body is invalid.',
      },
    });
  logger.error({ err }, 'Request failed');
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  });
}
export function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return 'No records\r\n';
  const keys = Object.keys(rows[0]);
  const cell = (v: unknown) =>
    '"' +
    String(v ?? '')
      .replace(/^(?:\s*[=+@\-]|[\t\r\n])/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return [keys.map(cell).join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join(
    '\r\n',
  );
}
