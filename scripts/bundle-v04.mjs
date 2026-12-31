// Builds one self-contained HTML file of v04/ for sharing as a test page.
// Usage: node scripts/bundle-v04.mjs <out.html>
// The vendored three.js is swapped for the same r128 build on cdnjs to keep the file small.
import {readFileSync,writeFileSync} from 'node:fs';
const out=process.argv[2]||'v04-bundle.html';
const read=f=>readFileSync(new URL('../v04/'+f,import.meta.url),'utf8');
function inline(file,name){
  const src=read(file).replace(/^import .*$/gm,'');
  const names=[...src.matchAll(/^export (?:const|function) (\w+)/gm)].map(m=>m[1]);
  // Only the first name of an `export const a = 1, b = 2` line is seen above, so stop if the game uses a name that is missing.
  for(const [,n] of app.matchAll(new RegExp('(?<![\\w.$])'+name+'\\.(\\w+)','g')))if(!names.includes(n)&&new RegExp('^export const .*, '+n+' = ','m').test(src))throw new Error(file+': '+name+'.'+n+' is not exported on a line of its own');
  return 'const '+name+'=(()=>{'+src.replace(/^export /gm,'')+'\nreturn {'+names.join(',')+'};})();';
}
const app=read('app.mjs').replace(/^import .*$/gm,'');
let html=read('index.html')
  .replace('</title>','</title>\n<meta name="claude:search" content="Avaruusseikkailu 0.4 Tukikohdat: a 3D space exploration and base building game in Finnish for the phone browser. Fly from orbit to the surface, scan for resources, build mines, a radar, a laboratory and a drone cargo field, upgrade the ship and open a second planet. Forests, drifting creatures, day, night and aurora.">')
  .replace('<link rel="stylesheet" href="./style.css">','<style>'+read('style.css')+'</style>')
  .replace('<script src="./vendor/three.min.js"></script>','<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>')
  .replace('<script type="module" src="./app.mjs"></script>',()=>'<script type="module">\n'+inline('terrain.mjs','T')+'\nconst {PLANETS,setPlanet}=T;\n'+inline('bases.mjs','B')+'\n'+inline('missions.mjs','Y')+'\n'+inline('game.mjs','G')+'\n'+inline('story.mjs','Z')+'\n'+inline('sky.mjs','K')+'\nconst {LOOK}=K;\n'+inline('fauna.mjs','C').replace(/\bSKY\b/g,'K.SKY')+'\n'+inline('life.mjs','L').replace(/\bSKY\b/g,'K.SKY')+'\n'+inline('props.mjs','P').replace(/\bSKY\b/g,'K.SKY')+'\n'+inline('models.mjs','M')+'\n'+inline('belt.mjs','V').replace(/\bhash\(/g,'T.hash(')+'\n'+inline('beltview.mjs','VW').replace(/\bSKY\b/g,'K.SKY')+'\n'+inline('audio.mjs','A')+'\n'+inline('flight.mjs','F')+'\n'+inline('look.mjs','X')+'\n'+app+'\n</script>');
writeFileSync(out,html);
console.log('wrote',out,html.length,'bytes');
