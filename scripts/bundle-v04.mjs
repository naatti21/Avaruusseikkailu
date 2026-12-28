// Builds one self-contained HTML file of v04/ for sharing as a test page.
// Usage: node scripts/bundle-v04.mjs <out.html>
// The vendored three.js is swapped for the same r128 build on cdnjs to keep the file small.
import {readFileSync,writeFileSync} from 'node:fs';
const out=process.argv[2]||'v04-bundle.html';
const read=f=>readFileSync(new URL('../v04/'+f,import.meta.url),'utf8');
function inline(file,name){
  const src=read(file).replace(/^import .*$/gm,'');
  const names=[...src.matchAll(/^export (?:const|function) (\w+)/gm)].map(m=>m[1]);
  return 'const '+name+'=(()=>{'+src.replace(/^export /gm,'')+'\nreturn {'+names.join(',')+'};})();';
}
const app=read('app.mjs').replace(/^import .*$/gm,'');
let html=read('index.html')
  .replace('<link rel="stylesheet" href="./style.css">','<style>'+read('style.css')+'</style>')
  .replace('<script src="./vendor/three.min.js"></script>','<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>')
  .replace('<script type="module" src="./app.mjs"></script>',()=>'<script type="module">\n'+inline('terrain.mjs','T')+'\nconst {BIOME,TOWER}=T;\n'+inline('game.mjs','G')+'\n'+app+'\n</script>');
writeFileSync(out,html);
console.log('wrote',out,html.length,'bytes');
