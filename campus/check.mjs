import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const f of ['public/art.js','public/setup.js','public/campus.js','netlify/functions/campus.mjs','lib/handler.mjs','lib/model.mjs','lib/view.mjs','lib/postgres.mjs']){
  execFileSync(process.execPath,['--check',f]);
}
for(const f of readdirSync('public')){
  assert(/\.(css|js|ttf|html|svg|txt)$/.test(f));
  if(f.endsWith('.ttf')||f==='OFL.txt')continue;
  assert(!/chatgpt|cloudflare|INTENDFLASH_ADMIN_|https?:\/\/(?!www\.w3\.org)/i.test(readFileSync('public/'+f,'utf8')),f);
}
console.log('Public assets and server syntax verified.');
