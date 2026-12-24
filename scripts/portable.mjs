import fs from 'node:fs/promises';
import path from 'node:path';
const {version}=JSON.parse(await fs.readFile('package.json','utf8'));
const output='release/Gestao-Igreja-'+version.split('.').slice(0,2).join('.')+'.html';
let html=await fs.readFile('dist/index.html','utf8');
const cssLinks=[...html.matchAll(/<link\b[^>]*href="([^"]+\.css)"[^>]*>/g)];
for(const m of cssLinks){const css=await fs.readFile(path.join('dist',m[1]),'utf8');html=html.replace(m[0],()=>'<style>'+css.replace(/<\/style/gi,'<\\/style')+'</style>');}
const scripts=[...html.matchAll(/<script\b[^>]*src="([^"]+\.js)"[^>]*><\/script>/g)];
if(scripts.length!==1)throw Error('Esperava exatamente um bundle JS; encontrado '+scripts.length);
for(const m of scripts){const js=await fs.readFile(path.join('dist',m[1]),'utf8');html=html.replace(m[0],()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>');}
if(/<(?:script|link)\b[^>]*(?:src|href)="(?!data:)[^"]+"/.test(html))throw Error('Dependência externa restante');
const notices=await fs.readFile('THIRD-PARTY-NOTICES.txt','utf8');
const closingBody=html.lastIndexOf('</body>');
if(closingBody===-1)throw Error('Corpo HTML não encontrado');
html=html.slice(0,closingBody)+'<script type="text/plain" id="third-party-notices">'+notices.replace(/<\/script/gi,'<\\/script')+'</script>'+html.slice(closingBody);
await fs.mkdir('release',{recursive:true});
await fs.writeFile(output,html);
console.log('Arquivo portátil:', (await fs.stat(output)).size,'bytes');
