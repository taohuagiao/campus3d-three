import { build } from 'vite';
import fs from 'node:fs';
import { registerCampus } from '../src/survey.js';
import { detailed } from '../src/buildings.js';

const geo=registerCampus(JSON.parse(fs.readFileSync('public/data/campus.geojson')));
const single=process.argv.includes('--library');
const rows=geo.features.filter(({properties:p})=>single?p.id==='building-25':p.kind==='corridor'||(p.kind==='building'&&detailed(p)));
const result=await build({configFile:false,build:{write:false,lib:{entry:'src/model-view.js',formats:['iife'],name:'Buildings'}}});
const js=[result].flat()[0].output.find(item=>item.type==='chunk').code;
const template=fs.readFileSync('scripts/model-view.html','utf8');
const license=fs.readFileSync('node_modules/three/LICENSE','utf8');
const html=template.replace('<!-- client -->',()=>'<script>window.assemblies='+JSON.stringify(rows)+';\n'+js.replaceAll('</script','<\\/script')+'</script>\n<!-- '+license+' -->');
const dir=single?'exports/library':'exports/buildings';
fs.mkdirSync(dir,{recursive:true});
if(single)fs.writeFileSync(dir+'/Library.html',html.replace('南校区建筑模型','图书馆南入口').replace('<h1>建筑模型</h1>','<h1>图书馆南入口</h1>'));
else fs.writeFileSync(dir+'/Buildings.html',html);
