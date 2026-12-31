// Build a clean Worker directory. Keep account settings and credentials outside the game.
import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
const out=process.argv[2];
if(!out)throw Error('Pass an output directory');
const local=filename=>new URL(filename,import.meta.url);
const src=readFileSync(local('../docs/Data/maps.js'),'utf8').trim();
const names=JSON.parse(src.slice(src.indexOf('['),src.lastIndexOf(']')+1)).map(m=>m.name);
if(names.length!==97||names.some(n=>typeof n!=='string'))throw Error('Unexpected map catalog');
mkdirSync(out,{recursive:true});
for(const file of ['worker.mjs','service.mjs','schema.sql'])copyFileSync(local(file),join(out,file));
const html=readFileSync(local('dashboard.html'),'utf8').replace('%%maps%%',()=>JSON.stringify(names).replaceAll('<','\\u003c'));
writeFileSync(join(out,'dashboard.html'),html);
