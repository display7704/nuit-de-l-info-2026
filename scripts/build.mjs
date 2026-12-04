import { copyFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tracks } from '../audio-textes.mjs';
import { recordings } from '../audio-reperes.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const dest = join(root,'dist');
const modules = ['musee.mjs','catalogue.mjs','data-detective.mjs','scene.mjs','scene-architecture.mjs','mouvement.mjs','exhibits.mjs','audioguide.mjs','audio-textes.mjs','audio-reperes.mjs','documents-musee.mjs','carnet.mjs','plan.mjs','vendor/three.module.js'];
const folders = ['assets/documents','assets/materials','assets/audio'];
const assets = (await Promise.all(folders.map(async folder => (await readdir(join(root,folder)))
  .filter(name=>/\.(?:jpg|webp|mp3)$/.test(name)).map(name=>join(folder,name))))).flat();
const files = ['index.html','styles.css','detective.css','plan.css','carnet.css',...modules,'vendor/THREE-LICENSE.txt',...assets];
const known = new Set(files);
for (const [key, paragraphs] of Object.entries(tracks)) {
  const marks = recordings[key];
  if (!known.has(join('assets','audio',key+'.mp3')) || marks?.starts.length !== paragraphs.length) {
    throw new Error('Piste ou repères incomplets pour '+key);
  }
}
for (const name of modules) {
  execFileSync(process.execPath,['--check',join(root,name)],{stdio:'inherit'});
  const src = await readFile(join(root,name),'utf8');
  for (const match of src.matchAll(/(?:from\s+|import\(\s*)['"]\.\/([^'"]+)['"]/g)) {
    if (!known.has(match[1])) throw new Error('Dépendance de distribution manquante : '+match[1]);
  }
}
await Promise.all([...new Set(files.map(dirname))].map(dir=>mkdir(join(dest,dir),{recursive:true})));
await Promise.all(files.map(name => copyFile(join(root,name),join(dest,name))));
console.log('Version statique prête dans dist/ · '+files.length+' fichiers.');
