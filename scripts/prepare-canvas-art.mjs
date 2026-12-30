import sharp from 'sharp';
import { readFile, mkdir, copyFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
// Originals remain untouched; only optimized project derivatives are produced.
const registry = JSON.parse(await readFile('.local/canvas-generation.json', 'utf8'));
const inventory = [];
for (const asset of registry) {
  const source = path.resolve('.local/artwork-sources', asset.group, `${asset.id}.png`);
  await mkdir(path.dirname(source), { recursive: true });
  await copyFile(asset.generatedPath, source);
  const root = 'apps/web/public/assets';
  const destination = path.join(root, asset.target);
  await mkdir(path.dirname(destination), { recursive: true });
  const image = sharp(source),
    meta = await image.metadata();
  if (asset.group === 'heroes') {
    await image
      .clone()
      .resize({ width: 1100, withoutEnlargement: true })
      .webp({ quality: 83, alphaQuality: 90 })
      .toFile(destination);
    const left = Math.floor(meta.width * 0.32),
      width = meta.width - left;
    await image
      .clone()
      .extract({ left, top: 0, width, height: meta.height })
      .resize({
        width: 512,
        height: 640,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 76, alphaQuality: 85 })
      .toFile(destination.replace('hero.webp', 'hero-mobile.webp'));
  } else if (asset.group === 'categories') {
    await image
      .clone()
      .resize(512, 512, { fit: 'cover' })
      .webp({ quality: 82 })
      .toFile(destination);
    await image
      .clone()
      .resize(256, 256, { fit: 'cover' })
      .webp({ quality: 78 })
      .toFile(destination.replace('.webp', '-small.webp'));
  } else if (asset.group === 'collections') {
    await image
      .clone()
      .resize(1200, 600, { fit: 'cover' })
      .webp({ quality: 82 })
      .toFile(destination);
    await image
      .clone()
      .resize(640, 320, { fit: 'cover' })
      .webp({ quality: 76 })
      .toFile(destination.replace('.webp', '-small.webp'));
  } else if (asset.group === 'decorations') {
    await image
      .trim({ background: '#00000000', threshold: 8 })
      .resize({
        width: 160,
        height: 220,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 85, alphaQuality: 95 })
      .toFile(destination);
  } else if (asset.id === 'paper') {
    await image.resize(360, 360, { fit: 'cover' }).webp({ quality: 60 }).toFile(destination);
  } else {
    await image
      .resize({
        width: 640,
        height: asset.id === 'onboarding' ? 960 : 640,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .webp({ quality: 76, alphaQuality: 85 })
      .toFile(destination);
  }
  const info = await sharp(destination).metadata();
  const variants =
    asset.group === 'heroes'
      ? [destination.replace('hero.webp', 'hero-mobile.webp')]
      : ['categories', 'collections'].includes(asset.group)
        ? [destination.replace('.webp', '-small.webp')]
        : [];
  const derivatives = await Promise.all(
    variants.map(async (file) => ({
      path: file.replaceAll('\\', '/'),
      bytes: (await stat(file)).size,
      purpose: asset.group === 'heroes' ? 'mobile composition' : 'responsive artwork display',
    })),
  );
  inventory.push({
    id: asset.id,
    group: asset.group,
    path: destination.replaceAll('\\', '/'),
    source: path.relative(process.cwd(), source).replaceAll('\\', '/'),
    width: info.width,
    height: info.height,
    bytes: (await stat(destination)).size,
    generated: true,
    generator: 'built-in image_gen',
    prompt: asset.prompt,
    derivatives,
  });
}
await mkdir('docs', { recursive: true });
await writeFile('docs/living-canvas-assets.json', JSON.stringify(inventory, null, 2) + '\n');
console.log(
  JSON.stringify({
    originals: inventory.length,
    optimizedBytes: inventory.reduce((sum, asset) => sum + asset.bytes, 0),
  }),
);
