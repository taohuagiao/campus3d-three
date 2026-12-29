import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const read = file=>readFileSync(file,'utf8');
const data = (file,type)=>'data:'+type+';base64,'+readFileSync('dist/'+file).toString('base64');
const html=read('dist/index.html');
const jsPath=html.match(/<script [^>]*src="([^"]+\.js)"/)[1];
const cssPath=html.match(/<link [^>]*href="([^"]+\.css)"/)[1];
let js=read('dist/'+jsPath);
for(const name of ['terrain.bin','terrain.json','campus.geojson']){
  const path='data/'+name;
  assert.ok(js.includes('./'+path),path);
  js=js.replaceAll('./'+path,data(path,'application/octet-stream'));
}
for(const id of ['frog','pink','little','mouse','bean','egg']){
  const path='models/'+id+'.glb';
  assert.ok(js.includes('./'+path),path);
  js=js.replaceAll('./'+path,data(path,'model/gltf-binary'));
}
assert.ok(js.includes('./audio/dragon-call.mp3'));
js=js.replaceAll('./audio/dragon-call.mp3',data('audio/dragon-call.mp3','audio/mpeg'));
assert.ok(js.includes('./audio/laugh.mp3'));
js=js.replaceAll('./audio/stance.mp3',data('audio/stance.mp3','audio/mpeg'));
js=js.replaceAll('./audio/laugh.mp3',data('audio/laugh.mp3','audio/mpeg'));
js=js.replaceAll('./characters/tomori.png',data('characters/tomori.png','image/png'));
const views=Array.from({length:6},(_,i)=>data('views/'+(i+1)+'.webp','image/webp'));
const boot='window.MMPT_VIEWS='+JSON.stringify(views)+';\n'+js.replaceAll('</script','<\\/script');
const result=html.replace(/<script [^>]*src="[^"]+\.js"><\/script>/,'')
  .replace(/<link [^>]*href="[^"]+\.css">/,()=>'<style>'+read('dist/'+cssPath)+'</style>')
  .replace('</body>',()=>'<script type="module">'+boot+'</script>\n<!-- '+read('node_modules/three/LICENSE')+'\n'+read('public/licenses/paving.txt')+'\n'+read('public/licenses/zh1z-campus.txt')+' -->\n</body>');
mkdirSync('exports',{recursive:true});
writeFileSync('exports/MMPT.html',result);
console.log('exports/MMPT.html',Buffer.byteLength(result),'bytes');
