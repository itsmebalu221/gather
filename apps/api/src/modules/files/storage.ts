import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { assert } from '../../core/http.js';
const root = path.resolve(process.env.UPLOAD_DIR || '.local/uploads');
const mode = process.env.STORAGE_DRIVER || 'local';
assert(
  ['local', 's3'].includes(mode),
  500,
  'STORAGE_CONFIG',
  'STORAGE_DRIVER must be local or s3.',
);
const bucket = process.env.S3_BUCKET;
if (mode === 's3') assert(bucket, 500, 'STORAGE_CONFIG', 'S3_BUCKET is required.');
if (process.env.NODE_ENV === 'production' && process.env.S3_ENDPOINT)
  assert(
    process.env.S3_ENDPOINT.startsWith('https://'),
    500,
    'STORAGE_CONFIG',
    'Production S3 endpoints must use HTTPS.',
  );
export const objectClient =
  mode === 's3'
    ? new S3Client({
        region: process.env.AWS_REGION || 'ap-south-1',
        endpoint: process.env.S3_ENDPOINT || undefined,
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      })
    : null;
function checkedKey(key: string) {
  assert(/^[a-z0-9]+\/[a-f0-9-]+\.webp$/.test(key), 400, 'INVALID_FILE', 'Invalid storage key.');
  return key;
}
function localPath(key: string) {
  const target = path.resolve(root, checkedKey(key));
  assert(target.startsWith(root + path.sep), 400, 'INVALID_FILE', 'Invalid storage path.');
  return target;
}
export const storage = {
  async put(key: string, body: Buffer) {
    checkedKey(key);
    if (objectClient) {
      await objectClient.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: 'image/webp',
          ServerSideEncryption: 'AES256',
          CacheControl: 'private, no-store',
        }),
      );
    } else {
      const target = localPath(key);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, body, { mode: 0o600 });
    }
  },
  async get(key: string) {
    checkedKey(key);
    if (objectClient) {
      const result = await objectClient.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      assert(result.Body, 404, 'NOT_FOUND', 'File not found.');
      return Buffer.from(await result.Body.transformToByteArray());
    }
    return readFile(localPath(key));
  },
  async remove(key: string) {
    checkedKey(key);
    if (objectClient)
      await objectClient.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    else
      await unlink(localPath(key)).catch((e) => {
        if (e.code !== 'ENOENT') throw e;
      });
  },
};
