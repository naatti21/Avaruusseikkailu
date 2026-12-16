// Builds one self-contained HTML file of cargo3d/ for sharing as a test page.
// Usage: node scripts/bundle-cargo3d.mjs <out.html>
import {readFileSync,writeFileSync} from 'node:fs';
const out=process.argv[2]||'cargo3d-bundle.html';
const read=f=>readFileSync(new URL('../cargo3d/'+f,import.meta.url),'utf8');
const game=read('game.mjs');
const names=[...game.matchAll(/^export (?:const|function) (\w+)/gm)].map(m=>m[1]);
const multi=[...game.matchAll(/^export const (\w+) = [^;]*?, (\w+) = [^;]*?, (\w+) = [^;]*?, (\w+) =/gm)].flatMap(m=>m.slice(1));
const gameJs='const G=(()=>{'+game.replace(/^export /gm,'')+'\nreturn {'+[...new Set([...names,...multi])].join(',')+'};})();';
const app=read('app.mjs').replace("import * as G from './game.mjs';",'');
let html=read('index.html')
  .replace('<link rel="stylesheet" href="./style.css">','<style>'+read('style.css')+'</style>')
  .replace('<script src="./vendor/three.min.js"></script>','<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>')
  .replace('<script type="module" src="./app.mjs"></script>','<script type="module">\n'+gameJs+'\n'+app+'\n</script>');
writeFileSync(out,html);
console.log('wrote',out,html.length,'bytes; exports',names.length+multi.length);
