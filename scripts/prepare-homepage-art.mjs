import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const assets = JSON.parse(
  await readFile(process.argv[2] || '.local/homepage-quality-art.json', 'utf8'),
);
const originals = '.local/artwork-sources/homepage-quality';
const output = 'apps/web/public/assets/artwork/homepage';
await mkdir(originals, { recursive: true });
await mkdir(output, { recursive: true });

const inventory = [];
for (const { id, prompt, transparent, source } of assets) {
  const original = `${originals}/${id}.png`;
  const path = `${output}/${id}.webp`;
  await copyFile(source, original);
  const artwork = sharp(original);
  if (transparent) artwork.trim({ background: '#00000000', threshold: 5 });
  await artwork
    .resize({ width: transparent ? 560 : 480, withoutEnlargement: true })
    .webp({ quality: transparent ? 80 : 78, alphaQuality: 92 })
    .toFile(path);
  const { width, height, hasAlpha } = await sharp(path).metadata();
  if (transparent && !hasAlpha) throw new Error(`Missing alpha channel in ${id}`);
  inventory.push({
    id,
    purpose: transparent ? 'Homepage promotion' : 'City landmark',
    prompt,
    original,
    path,
    width,
    height,
    hasAlpha,
    bytes: (await stat(path)).size,
  });
}
await writeFile('docs/homepage-artwork.json', JSON.stringify(inventory, null, 2) + '\n');
