import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {SYSTEMS,CARGO} from '../game-core.mjs';
const files=['index.html','styles.css','app.mjs','game-core.mjs','sw.js','manifest.webmanifest'];
for(const f of files)assert.ok(existsSync(f),'Missing '+f);
// The UI resolves artwork from game IDs. A missing file also breaks offline installation.
const sw=readFileSync('sw.js','utf8');
for(const {id} of [...SYSTEMS,...CARGO]){
  const path='./assets/'+id+'.svg';
  const svg=readFileSync(path);
  assert.ok(svg.length>0&&svg.length<50000,'Invalid SVG size: '+path);
  assert.ok(sw.includes(path),'Missing offline asset: '+path);
}
const html=readFileSync('index.html','utf8');
for(const id of ['viewport','space','overlay','panel','actions','naming','where','credits','fuel','distance','notice'])assert.ok(html.includes('id="'+id+'"'),'Missing UI '+id);
assert.ok(!/https?:\/\/.*(cdn|jsdelivr|unpkg)/i.test(html),'Prototype must not depend on a CDN');
JSON.parse(readFileSync('manifest.webmanifest','utf8'));
console.log('Static files and manifest: OK');