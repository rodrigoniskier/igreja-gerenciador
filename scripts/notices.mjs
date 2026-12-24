import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const dirs=execFileSync('npm',['ls','--all','--omit=dev','--parseable'],{encoding:'utf8'}).trim().split('\n').slice(1);
const seen=new Map(),pieces=['Gestão Igreja 2.1 — avisos de bibliotecas de execução','Código próprio: Rodrigo Niskier Ferreira Barbosa.'];
for(const dir of [...new Set(dirs)]){
  try{
    const p=JSON.parse(await fs.readFile(path.join(dir,'package.json'),'utf8'));
    const docs=(await fs.readdir(dir)).filter(n=>/^(?:licen[sc]e|notice|copying)(?:[.\-_].*|$)/i.test(n));
    pieces.push('\n'+p.name+' '+p.version+' ('+JSON.stringify(p.license||'consulte o pacote')+')');
    for(const doc of docs){
      const f=path.join(dir,doc);
      if(!(await fs.stat(f)).isFile())continue;
      const text=(await fs.readFile(f,'utf8')).trim(),known=seen.get(text);
      // O mesmo texto de licença aparece uma vez só; os demais pacotes apontam para ele.
      if(known)pieces.push(doc+': texto idêntico ao de '+known);
      else{seen.set(text,p.name);pieces.push(doc+'\n'+text);}
    }
  }catch{ /* optional unset peer */ }
}
await fs.writeFile('THIRD-PARTY-NOTICES.txt',pieces.join('\n')+'\n');
