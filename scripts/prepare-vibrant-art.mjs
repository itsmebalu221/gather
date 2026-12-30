import sharp from 'sharp';
import { readFile, mkdir, copyFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
const registry = JSON.parse(await readFile('.local/vibrant-generation.json', 'utf8'));
const inventory = [];
for (const asset of registry) {
  if (!asset.generatedPath) continue;
  const source = path.resolve('.local/artwork-sources/vibrant', asset.group, asset.id + '.png');
  await mkdir(path.dirname(source), { recursive: true });
  await copyFile(asset.generatedPath, source);
  const dest = path.join('apps/web/public/assets', asset.target);
  await mkdir(path.dirname(dest), { recursive: true });
  const image = sharp(source),
    meta = await image.metadata();
  const variants = [];
  if (asset.group === 'heroes') {
    await image.clone().resize({ width: 1100 }).webp({ quality: 81 }).toFile(dest);
    // Each generated scene reserves its left third for copy; mobile uses the subject-bearing right area.
    const left = Math.round(meta.width * 0.32),
      width = meta.width - left;
    await image
      .clone()
      .extract({ left, top: 0, width, height: meta.height })
      .resize(512, 640, { fit: 'cover', position: sharp.strategy.attention })
      .webp({ quality: 77 })
      .toFile(dest.replace('hero.webp', 'hero-mobile.webp'));
    variants.push(dest.replace('hero.webp', 'hero-mobile.webp'));
  } else if (asset.group === 'categories') {
    await image.clone().resize(512, 512).webp({ quality: 83 }).toFile(dest);
    await image
      .clone()
      .resize(256, 256)
      .webp({ quality: 80 })
      .toFile(dest.replace('.webp', '-small.webp'));
    variants.push(dest.replace('.webp', '-small.webp'));
  } else if (asset.group === 'collections') {
    await image.clone().resize(1200, 600, { fit: 'cover' }).webp({ quality: 82 }).toFile(dest);
    await image
      .clone()
      .resize(640, 320, { fit: 'cover' })
      .webp({ quality: 78 })
      .toFile(dest.replace('.webp', '-small.webp'));
    variants.push(dest.replace('.webp', '-small.webp'));
  } else if (asset.group === 'decorations') {
    await image
      .clone()
      .trim({ background: '#00000000', threshold: 8 })
      .resize(160, 220, { fit: 'contain', background: '#00000000' })
      .webp({ quality: 87, alphaQuality: 95 })
      .toFile(dest);
  } else {
    await image
      .resize({ width: 640, height: asset.group === 'onboarding' ? 960 : 640, fit: 'cover' })
      .webp({ quality: 80 })
      .toFile(dest);
  }
  const info = await sharp(dest).metadata();
  inventory.push({
    ...asset,
    path: dest.replaceAll('\\', '/'),
    source: path.relative(process.cwd(), source).replaceAll('\\', '/'),
    width: info.width,
    height: info.height,
    bytes: (await stat(dest)).size,
    generated: true,
    generator: 'built-in image_gen',
    derivatives: await Promise.all(
      variants.map(async (file) => ({
        path: file.replaceAll('\\', '/'),
        bytes: (await stat(file)).size,
      })),
    ),
  });
}
await writeFile('docs/vibrant-canvas-assets.json', JSON.stringify(inventory, null, 2) + '\n');
console.log({
  originals: inventory.length,
  files: inventory.reduce((n, a) => n + 1 + a.derivatives.length, 0),
  bytes: inventory.reduce(
    (n, a) => n + a.bytes + a.derivatives.reduce((s, v) => s + v.bytes, 0),
    0,
  ),
});
