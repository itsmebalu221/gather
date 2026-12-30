import sharp from 'sharp';
import {readFile,writeFile,mkdir,copyFile,stat} from 'node:fs/promises';
import path from 'node:path';
const registry=JSON.parse(await readFile('.local/discovery-generation.json','utf8'));
const previous=JSON.parse(await readFile('docs/vibrant-canvas-assets.json','utf8'));
const inventory=previous.filter(a=>!['heroes','decorations'].includes(a.group));
for(const asset of registry){
 if(!asset.generatedPath)continue;
 const source=path.resolve('.local/artwork-sources/discovery',asset.id+'.png');
 await mkdir(path.dirname(source),{recursive:true});await copyFile(asset.generatedPath,source);
 const dest=path.join('apps/web/public/assets',asset.target);await mkdir(path.dirname(dest),{recursive:true});
 // Trim transparent canvas only. Faces and instruments are never center-cropped.
 await sharp(source).trim({background:'#00000000',threshold:5}).resize({width:asset.format==='wide'?1200:640,withoutEnlargement:true}).webp({quality:82,alphaQuality:92}).toFile(dest);
 const meta=await sharp(dest).metadata();
 inventory.push({...asset,group:'campaigns',path:dest.replaceAll('\\','/'),source:path.relative(process.cwd(),source).replaceAll('\\','/'),width:meta.width,height:meta.height,bytes:(await stat(dest)).size,generated:true,generator:'built-in image_gen',derivatives:[]});
}
await writeFile('docs/discovery-canvas-assets.json',JSON.stringify(inventory,null,2)+'\n');
console.log(JSON.stringify(inventory.filter(a=>a.group==='campaigns').map(a=>({id:a.id,width:a.width,height:a.height,bytes:a.bytes}))));
