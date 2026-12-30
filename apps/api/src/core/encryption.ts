import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { config } from './config.js';
const key = createHash('sha256')
  .update(process.env.MAIL_ENCRYPTION_KEY || config.SESSION_SECRET)
  .digest();
export function sealMail(body: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(body, 'utf8'), cipher.final()]);
  return `enc:v1:${Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url')}`;
}
export function openMail(body: string) {
  if (!body.startsWith('enc:v1:')) return body;
  const value = Buffer.from(body.slice(7), 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12));
  decipher.setAuthTag(value.subarray(12, 28));
  return Buffer.concat([decipher.update(value.subarray(28)), decipher.final()]).toString('utf8');
}
