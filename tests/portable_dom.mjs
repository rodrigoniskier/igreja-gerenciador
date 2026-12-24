// Testes do arquivo portátil final. Uso: npm run test:portable   (ou: node tests/portable_dom.mjs <cenário> [arquivo.html])
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as X from 'xlsx';
import {boot,login,go,sleep,newStore,PASS} from './support/portable-page.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const release=path.join(ROOT,'release');
const HTML=process.argv[3]||path.join(release,fs.existsSync(release)?fs.readdirSync(release).filter(f=>f.endsWith('.html')).sort().at(-1):'');
const Y=new Date().getFullYear();
const BACKUP='Backup-Ficticio-2026';
const start=async(store,opt)=>{const a=await boot(HTML,store,opt);await login(a,!store?.ready);if(store)store.ready=true;return a;};
const status=(a,re)=>a.until(()=>[...a.d.querySelectorAll('[role=status],[role=alert]')].find(e=>re.test(e.textContent)),20000,'aviso '+re);
const button=(a,re,root=a.d)=>a.until(()=>[...root.querySelectorAll('button')].find(b=>re.test(b.textContent.trim())||re.test(b.getAttribute('aria-label')||'')),10000,'botão '+re);
const press=async(a,re,root)=>{const b=await button(a,re,root);await a.until(()=>!b.disabled);a.click(b);await sleep(30);};
const type=async(a,label,value)=>{const el=await a.until(()=>a.field(label),10000,'campo '+label);await a.until(()=>!el.disabled);a.set(el,value);await sleep(5);return el;};
const send=async a=>{await sleep(20);assert.ok(a.submit(a.d.querySelector('.main-content form')),'formulário incompleto');};
const sheet=async(a,i=0)=>{await a.until(()=>a.downloads[i]);const wb=X.read(await a.downloads[i].blob.arrayBuffer(),{type:'array'});return Object.fromEntries(wb.SheetNames.map(n=>[n,X.utils.sheet_to_json(wb.Sheets[n],{header:1})]));};
const box=(a,re)=>a.until(()=>[...a.d.querySelectorAll('.section-box')].find(b=>re.test(b.textContent)));
const upload=async(a,name,data)=>{const el=await a.until(()=>a.d.querySelector('.main-content input[type=file]'));a.files(el,[new File([data],name)]);};
const ok=a=>{assert.deepEqual(a.errors,[]);assert.deepEqual(a.http,[]);};

async function makeBackup(a,password=BACKUP){await go(a,'Backup e restauração');const n=a.downloads.length;await type(a,'Senha exclusiva do backup (mínimo 12 caracteres)',password);await type(a,'Repita a senha do backup',password);await press(a,/Baixar backup protegido/);await status(a,/Download do backup/);await a.until(()=>a.downloads[n]);return a.downloads[n].blob;}
async function restore(a,data,password=BACKUP){await go(a,'Backup e restauração');await a.until(()=>!a.d.getElementById('backup-file').disabled);a.files(a.d.getElementById('backup-file'),[new File([data],'b.json')]);
  if(password){await type(a,'Senha do arquivo de backup',password);await press(a,/Descriptografar/);}else await press(a,/Validar backup legado/);
  await a.until(()=>/Prévia de substituição/.test(a.text())||a.d.querySelector('[role=alert]'),20000);const e=a.d.querySelector('[role=alert]');if(e)throw Error(e.textContent);
  await type(a,'Digite SUBSTITUIR para confirmar','SUBSTITUIR');await press(a,/Restaurar e substituir/);await status(a,/Restauração concluída/);}

const scenarios={
async 'fluxo completo: EBD, tesouraria, orçamento, backup, restauração e recarga'(){
  const store=newStore();let a=await start(store);
  await go(a,'Escola Bíblica Dominical');await press(a,/^Classes$/);await type(a,'Nome da classe','Adultos');await send(a);await status(a,/Classe salva/);
  await type(a,'Nome da classe','ADULTOS ');await send(a);await status(a,/Já existe uma classe/);
  await press(a,/^Matrículas$/);const classe=(await a.table('ebdClasses'))[0].id;
  await a.until(()=>a.d.querySelector('form select option:nth-child(2)'));a.set(a.d.querySelector('form select'),String(classe));
  for(const n of ['Aluno Fictício A','Aluno Fictício B']){await type(a,'Nome do aluno',n);await send(a);await a.until(()=>a.field('Nome do aluno').value==='');}
  assert.equal((await a.table('ebdAlunos')).length,2);
  await press(a,/^Chamada$/);a.set(a.d.querySelector('form select'),String(classe));await type(a,'Data da aula','2026-01-11');
  const check=await a.until(()=>a.d.querySelector('.ebd-roster input'));a.click(check);await type(a,'Visitantes (sem nome)','2');await type(a,'Oferta recebida na EBD (R$)','1.015,50');await send(a);await status(a,/Chamada salva/);
  await a.until(()=>/Frequência50%/.test(a.text()));assert.equal((await a.table('ebdAulas'))[0].oferta,1015.5);
  await press(a,/^Editar$/);assert.equal((await a.until(()=>a.field('Oferta recebida na EBD (R$)'))).value,'1015,50');for(const c of a.d.querySelectorAll('.ebd-roster input'))if(!c.checked)a.click(c);await send(a);await a.until(()=>/Frequência100%/.test(a.text()));
  await press(a,/Exportar relatório Excel/);assert.equal((await sheet(a))['Chamadas nominais'].length,2);
  await go(a,'Tesouraria');await press(a,/^Lançamentos$/);
  for(const [t,c,v] of [['Receita','Dízimos','1.121,50'],['Despesa','Energia','20,25'],['Despesa','energia','R$ 10']]){await type(a,'Data',`${Y}-02-11`);a.set(a.d.querySelector('[aria-label="Natureza"]'),t);await type(a,'Categoria',c);await type(a,'Valor (R$)',v);await send(a);await a.until(()=>a.field('Valor (R$)').value==='');await status(a,/Lançamento salvo/);}
  assert.deepEqual((await a.table('tesouraria')).map(r=>[r.valor,r.categoria]),[['1121.50','Dízimos'],['20.25','Energia'],['10.00','Energia']]);
  await press(a,/^Relatórios$/);await a.until(()=>/R\$\s?1\.091,25/.test(a.text()));
  await press(a,/^Orçamento$/);await press(a,/Abrir orçamento de/);await a.until(()=>a.d.querySelector('[aria-label="Variação Dízimos"]'));
  a.set(a.d.querySelector('[aria-label="Variação Dízimos"]'),'10');await sleep(10);a.set(a.d.querySelector('[aria-label="Ajuste Dízimos"]'),'1.000,00');await sleep(10);a.set(a.d.querySelector('[aria-label="Justificativa Dízimos"]'),'Hipótese');await press(a,/Salvar orçamento/);await status(a,/Orçamento salvo/);
  assert.match(a.text(),/R\$\s?2\.233,65/); // 1121,50 × 1,10 + 1000
  const blob=await makeBackup(a);const raw=await blob.text();assert.ok(!raw.includes('Fictício')&&!raw.includes('Dízimos'));
  const before={};for(const t of ['ebdClasses','ebdAlunos','ebdAulas','tesouraria','orcamentos','configuracoes'])before[t]=await a.table(t);
  await go(a,'Identidade visual');await type(a,'Nome da igreja','Temporária');await send(a);await status(a,/Identidade visual salva/);
  await assert.rejects(restore(a,raw,'senha-incorreta'),/senha incorreta/);
  a.files(a.d.getElementById('backup-file'),[new File([raw.slice(0,-40)],'b.json')]);await status(a,/JSON inválido ou corrompido/);
  const tampered=JSON.parse(raw);tampered.ciphertext='AAAA'+tampered.ciphertext.slice(4);await assert.rejects(restore(a,JSON.stringify(tampered)),/alterado/);
  await restore(a,raw);for(const t of Object.keys(before))assert.deepEqual(await a.table(t),before[t],t);
  a.close();a=await start(store);await a.until(()=>/Comunidade fictícia/.test(a.text()));await go(a,'Tesouraria');await press(a,/^Orçamento$/);await press(a,/Referência/);assert.equal((await a.until(()=>a.d.querySelector('[aria-label="Justificativa Dízimos"]'))).value,'Hipótese');
  await press(a,/Excluir orçamento/);await status(a,/Orçamento excluído/);assert.equal((await a.table('orcamentos')).length,0);ok(a);},
async 'editar em Atividades e ir para Atas não altera a ata'(){
  const a=await start();await a.put('atas',[{id:1,numero:'017',concilio:'Conselho',deliberacoes:'Texto da ata'}]);await a.put('atividades',[{id:1,nome:'Culto',data:'2026-05-01',lider:'L'}]);
  await go(a,'Atividades');await press(a,/^Editar Culto$/);await status(a,/^$/).catch(()=>{});assert.match(a.text(),/Editando registro #1/);
  await go(a,'Livro de atas');await sleep(100);assert.ok(!/Editando/.test(a.text()));
  a.d.querySelector('form.form-card').dispatchEvent(new a.w.Event('submit',{bubbles:true,cancelable:true}));await sleep(200);
  assert.deepEqual(await a.table('atas'),[{id:1,numero:'017',concilio:'Conselho',deliberacoes:'Texto da ata'}]);ok(a);},
async 'aviso antes de perder o que foi digitado'(){
  let answer=false;const a=await start(undefined,{confirm:()=>answer});await go(a,'Livro de atas');
  const el=await a.until(()=>a.d.querySelector('[name=deliberacoes]'));a.set(el,'Ata longa');await sleep(50);
  a.click(a.link('Atividades'));await sleep(100);assert.match(a.d.querySelector('.main-content h2').textContent,/Livro de atas/);assert.equal(a.d.querySelector('[name=deliberacoes]').value,'Ata longa');
  const e=new a.w.Event('beforeunload',{cancelable:true});a.w.dispatchEvent(e);assert.equal(e.defaultPrevented,true);
  await press(a,/Bloquear/);await sleep(50);assert.ok(a.d.querySelector('[name=deliberacoes]'));
  answer=true;await go(a,'Atividades');const n=a.dialogs.length;await go(a,'Secretaria');assert.equal(a.dialogs.length,n,'sem nada digitado, não pergunta');
  const f=new a.w.Event('beforeunload',{cancelable:true});a.w.dispatchEvent(f);assert.equal(f.defaultPrevented,false);
  await go(a,'Tesouraria');await press(a,/^Orçamento$/);await press(a,/Abrir orçamento de/);const m=a.dialogs.length;await go(a,'Backup e restauração');assert.equal(a.dialogs.length,m,'orçamento só aberto não pergunta');ok(a);},
async 'membros: busca sem acento, ordem, cargo fora da lista, nome em branco, repetido e clique duplo'(){
  const answers=[];const a=await start(undefined,{confirm:()=>answers.length?answers.shift():true});await a.put('membros',[{id:1,nome:'Zélia Araújo',cargo:'Membro'},{id:2,nome:'João Conceição',cargo:'Evangelista'},{id:3,nome:'Ana',cargo:'Membro'}]);
  await go(a,'Secretaria');await press(a,/Pesquisar Membros/);await a.until(()=>a.d.querySelectorAll('tbody tr').length===3);
  assert.deepEqual([...a.d.querySelectorAll('tbody tr')].map(r=>r.cells[0].textContent),['Ana','João Conceição','Zélia Araújo']);
  a.set(a.d.querySelector('.search-box input'),'joao conceicao');await a.until(()=>a.d.querySelectorAll('tbody tr').length===1);
  await press(a,/Abrir ficha de João/);const s=await a.until(()=>a.d.querySelector('[name=cargo]'));assert.equal(s.value,'Evangelista');a.set(a.d.querySelector('[name=telefone]'),'83 9');await send(a);await status(a,/Ficha atualizada/);
  assert.deepEqual((await a.table('membros'))[1],{id:2,nome:'João Conceição',cargo:'Evangelista',telefone:'83 9'});assert.equal(a.d.querySelector('.search-box input').value,'joao conceicao','a busca continua');
  await press(a,/Voltar/);await press(a,/Adicionar Membro/);const form=await a.until(()=>a.d.querySelector('form'));
  a.set(form.querySelector('[name=nome]'),'   ');a.set(form.querySelector('[name=cargo]'),'Membro');await send(a);await status(a,/Preencha o campo/);
  a.set(form.querySelector('[name=nome]'),' ANA ');await sleep(20);answers.push(false);await send(a);await sleep(150);assert.equal((await a.table('membros')).length,3);
  a.set(form.querySelector('[name=nome]'),'Novo');await sleep(20);a.submit(form);a.submit(form);await status(a,/Membro cadastrado/);assert.equal((await a.table('membros')).length,4);
  await press(a,/Baixar Tudo/);const x=(await sheet(a)).Membros;assert.deepEqual(x[0].slice(0,3),['ID','Nome Completo','Cargo']);assert.equal(x.length,5);ok(a);},
async 'importação pela tela, com CSV brasileiro'(){
  const a=await start();await go(a,'Campos e importação');await upload(a,'m.csv',new TextEncoder().encode('Nome Completo;Data de Nascimento;Telefone\nJoão;10/05/1980;083999\n'));await status(a,/1 membro importado/);
  assert.deepEqual(await a.table('membros'),[{id:1,nome:'João',nascimento:'1980-05-10',telefone:'083999',cargo:'Membro'}]);
  await upload(a,'m.csv',new TextEncoder().encode('Nome Completo\nJoão\n'));await status(a,/já estão no cadastro/);assert.equal((await a.table('membros')).length,1);
  await upload(a,'x.xlsx',new Uint8Array([0x50,0x4b,1,2,3]));await status(a,/Importação não concluída/);ok(a);},
async 'campos: rótulos comuns, lista de opções, remoção e restauração'(){
  const a=await start();await go(a,'Campos e importação');
  for(const n of ['E-mail','Data de batismo?','2º telefone']){await type(a,'Nome (Ex: Data Batismo)',n);await press(a,/^Adicionar$/);await a.until(()=>[...a.d.querySelectorAll('tbody td')].some(t=>t.textContent===n));}
  a.set(a.field('Tipo'),'select');await sleep(20);await type(a,'Nome (Ex: Data Batismo)','Forma de entrada');await type(a,'Opções, separadas por vírgula','Batismo, Transferência');await press(a,/^Adicionar$/);await a.until(()=>[...a.d.querySelectorAll('tbody td')].some(t=>t.textContent==='Forma de entrada'));
  await type(a,'Nome (Ex: Data Batismo)','e-MAIL');await press(a,/^Adicionar$/);await status(a,/Já existe um campo/);await type(a,'Nome (Ex: Data Batismo)','');
  await go(a,'Secretaria');await press(a,/Adicionar Membro/);const sel=await a.until(()=>a.d.querySelector('[name=forma_de_entrada]'));assert.equal(sel.options.length,3);assert.ok(a.d.querySelector('[name=campo_2_telefone]'));
  await go(a,'Campos e importação');await press(a,/Remover campo E-mail/);await status(a,/removido/);await press(a,/Restaurar Padrão/);await status(a,/restaurados/);assert.match(a.dialogs.at(-1)[1],/2º telefone/);ok(a);},
async 'troca de senha local e entrada com a senha nova'(){
  const store=newStore();let a=await start(store);await go(a,'Campos e importação');const NEW='Outra-senha-ficticia';
  await type(a,'Senha atual','errada-errada');await type(a,'Senha nova',NEW);await type(a,'Repita a senha nova',NEW);await press(a,/^Trocar senha$/);const f=a.field('Senha atual').closest('form');a.submit(f);await status(a,/não confere/);
  await type(a,'Senha atual',PASS);await sleep(20);a.submit(f);await status(a,/Senha trocada/);a.close();
  a=await boot(HTML,store);await a.until(()=>a.field('Senha local'));a.set(a.field('Senha local'),PASS);await sleep(20);a.submit(a.d.querySelector('form'));await status(a,/Senha incorreta/);
  a.set(a.field('Senha local'),NEW);await sleep(20);a.submit(a.d.querySelector('form'));await a.until(()=>a.link('Tesouraria'),20000);ok(a);},
async 'senha e backup da versão original'(){
  const store=newStore();store.ls={app_password:'1234'};let a=await boot(HTML,store);await a.until(()=>a.field('Senha local'));a.set(a.field('Senha local'),'1234');await sleep(20);a.submit(a.d.querySelector('form'));
  await a.until(()=>a.field('Nome da igreja'),20000);assert.equal(a.w.localStorage.getItem('app_password'),null);a.set(a.field('Nome da igreja'),'Igreja');a.set(a.field('E-mail Google para backup'),'a@example.org');await sleep(20);a.submit(a.d.querySelector('form'));await a.until(()=>a.link('Tesouraria'));
  await a.put('orcamentos',[{id:'2027-referencia',ano:2027}]);
  const old={membros:[{id:1,nome:'Antigo',cargo:'Membro',profissao:'x'}],tesouraria:[{id:1,tipo:'Entrada (Dízimo)',valor:'100.5',data:Y+'-03-01',categoria:'Dízimo',descricao:'x'},{id:2,tipo:'Saída (Pagamento)',valor:'abc',data:Y+'-03-01',categoria:'Luz'}],atividades:[],atas:[{id:1,numero:'1',concilio:'C'}],ebd:[{id:1,classe:'Jovens',data:Y+'-03-02',presentes:'7',matriculados:'9'}],date:'2025-04-01T10:00:00.000Z'};
  await restore(a,JSON.stringify(old),null);assert.deepEqual(await a.table('membros'),old.membros);assert.equal((await a.table('orcamentos')).length,1);assert.equal((await a.table('configuracoes')).length,1);
  await go(a,'Tesouraria');await a.until(()=>/R\$\s?100,50/.test(a.text())&&/Registros a revisar \(1\)/.test(a.text()));await go(a,'Escola Bíblica Dominical');await a.until(()=>/Presentes informados7/.test(a.text()));ok(a);},
async 'restauração que falha no meio não altera nada'(){
  const a=await start();await a.put('membros',[{id:1,nome:'Atual',cargo:'Membro'}]);const bad={membros:[{id:1,nome:'A'},{id:1,nome:'B'}],tesouraria:[],atividades:[],atas:[],ebd:[]};
  await go(a,'Backup e restauração');a.files(a.d.getElementById('backup-file'),[new File([JSON.stringify(bad)],'b.json')]);await status(a,/duplicado/);assert.equal((await a.table('membros'))[0].nome,'Atual');
  a.files(a.d.getElementById('backup-file'),[new File(['{"x":1}'],'b.json')]);await status(a,/não contém todas/);ok(a);},
async 'configuração antiga com campo repetido não impede abrir nem fazer backup'(){
  const store=newStore();let a=await start(store);const f=(name,label)=>({name,label,type:'text',required:false,options:[]});await a.put('configuracoes',[{id:'membros',fields:[f('nome','Nome Completo'),f('cargo','Cargo'),f('tel2','Tel'),f('tel2','Tel'),f('id','ID')]}]);a.close();a=await start(store);
  await go(a,'Secretaria');await press(a,/Adicionar Membro/);await a.until(()=>a.d.querySelector('[name=tel2]'));assert.equal(a.d.querySelectorAll('form [name=tel2]').length,1);assert.equal(a.d.querySelectorAll('form [name=id]').length,0);
  const raw=await(await makeBackup(a)).text();await restore(a,raw);ok(a);},
async 'textos com código não executam e registro defeituoso não deixa a tela em branco'(){
  const a=await start();const p='<img src=x onerror="globalThis.__x=1"><script>globalThis.__x=1</script>';await a.put('membros',[{id:1,nome:p,cargo:p}]);await a.put('atividades',[{id:1,nome:p,data:p}]);await a.put('ebdClasses',[{id:1,nome:p,ativa:true},{id:2,ativa:true}]);await a.put('ebdAlunos',[{id:1,classeId:1}]);await a.put('tesouraria',[{id:1,tipo:'Receita',valor:'1',categoria:p,descricao:p,data:Y+'-01-01'},{id:2}]);
  for(const l of ['Secretaria','Atividades','Escola Bíblica Dominical','Tesouraria','Visão geral']){await go(a,l);await sleep(60);assert.ok(a.text().length>200,l);}
  assert.equal(a.d.querySelectorAll('#root img, #root script').length,0);assert.equal(globalThis.__x,undefined);ok(a);},
async 'ata em Word abre como XML válido, mesmo com campos vazios'(){
  const a=await start();await a.put('atas',[{id:1,numero:'017/2026',concilio:'Conselho & Cia <x>',pauta:'01 - A\n02 - B',deliberacoes:'Ok\u000bfim\u0001.'}]);await go(a,'Livro de atas');await press(a,/Baixar DOCX/);await a.until(()=>a.downloads.length,20000);assert.equal(a.downloads[0].name,'Minuta_Ata_017-2026.docx');
  const cfb=X.read?Buffer.from(await a.downloads[0].blob.arrayBuffer()):null;fs.writeFileSync(path.join(os.tmpdir(),'ata-ficticia.docx'),cfb);const {default:JSZip}=await import('jszip');const xml=await(await JSZip.loadAsync(cfb)).file('word/document.xml').async('string');
  const doc=new a.w.DOMParser().parseFromString(xml,'application/xml');assert.equal(doc.getElementsByTagName('parsererror').length,0);assert.ok(!/undefined/.test(doc.documentElement.textContent));assert.match(doc.documentElement.textContent,/CONSELHO & CIA <X>/);ok(a);},
async 'listas longas: 100 por vez na tela, tudo na impressão'(){
  let printed=0;const a=await start(undefined,{onPrint:w=>{printed=w.document.querySelectorAll('.main-content tbody')[2].rows.length;}});await a.put('tesouraria',Array.from({length:350},(_,i)=>({id:i+1,tipo:'Receita',valor:'1.00',data:`${Y}-01-01`,categoria:'A',descricao:'Item '+(i+1)})));
  await go(a,'Tesouraria');const b=await a.until(()=>/Mostrando 100 de 350/.test(a.text()));assert.ok(b);await press(a,/Imprimir/);assert.equal(printed,350);await a.until(()=>/Mostrando 100 de 350/.test(a.text()));
  await press(a,/^Lançamentos$/);await a.until(()=>a.field('Buscar lançamento'));a.set(a.field('Buscar lançamento'),'item 349');await a.until(()=>[...a.d.querySelectorAll('tbody tr')].length===1);ok(a);},
async 'arquivo aberto do disco C: marca a página atual no menu'(){
  const a=await start(undefined,{url:'file:///C:/Igreja/Gestao-Igreja.html'});for(const l of ['Tesouraria','Livro de atas','Visão geral']){await go(a,l);assert.deepEqual([...a.d.querySelectorAll('nav [aria-current=page]')].map(x=>x.textContent),[l]);}ok(a);},
async 'lembrete de backup'(){
  const a=await start();assert.ok(!/Fazer backup agora/.test(a.text()));await a.put('membros',[{id:1,nome:'Ana',cargo:'Membro'}]);await go(a,'Tesouraria');await go(a,'Visão geral');await a.until(()=>/Fazer backup agora/.test(a.text()));await makeBackup(a);await go(a,'Visão geral');await sleep(100);assert.ok(!/Fazer backup agora/.test(a.text()));ok(a);},
async 'nota de autoria em todas as telas'(){
  const NOTE='Desenvolvido por Rodrigo Niskier | contato: niskier.rodrigo@gmail.com';const seen=[];
  const has=(a,screen)=>{const found=[...a.d.querySelectorAll('body *')].filter(e=>!e.children.length&&!/^(SCRIPT|STYLE)$/.test(e.tagName)&&/Desenvolvido por/.test(e.textContent));assert.equal(found.length,1,screen);const e=found[0];assert.equal(e.textContent,NOTE,screen);
    for(let x=e;x;x=x.parentElement){const c=a.w.getComputedStyle(x);assert.ok(c.display!=='none'&&c.visibility!=='hidden'&&!x.hidden,screen);}
    const c=a.w.getComputedStyle(e);assert.ok(!['fixed','absolute','sticky'].includes(c.position),screen);assert.ok(a.d.getElementById('root').compareDocumentPosition(e)&4,screen);seen.push(screen);};
  const store=newStore();let a=await boot(HTML,store);await a.until(()=>a.field('Confirme a senha'));has(a,'criar senha');
  a.set(a.field('Senha local'),PASS);a.set(a.field('Confirme a senha'),PASS);await sleep(20);a.submit(a.d.querySelector('form'));await a.until(()=>a.field('Nome da igreja'),20000);has(a,'configuração inicial');
  a.set(a.field('Nome da igreja'),'Comunidade fictícia');a.set(a.field('E-mail Google para backup'),'teste@example.org');await sleep(20);a.submit(a.d.querySelector('form'));await a.until(()=>a.link('Tesouraria'),20000);
  const menu=[...a.d.querySelectorAll('nav[aria-label="Menu principal"] a')].map(x=>x.textContent.trim());assert.equal(menu.length,9);
  for(const layout of ['sidebar','top']){await go(a,'Identidade visual');a.set(a.field('Posição do menu'),layout);await sleep(20);await send(a);await a.until(()=>a.d.querySelector('.layout-'+layout));for(const l of menu){await go(a,l);await sleep(60);has(a,layout+' · '+l);}}
  for(const [l,tabs] of [['Secretaria',[/Pesquisar Membros/,/Voltar/,/Adicionar Membro/,/Voltar/,/Gerar Relatórios/]],['Escola Bíblica Dominical',[/^Classes$/,/^Matrículas$/,/^Chamada$/]],['Tesouraria',[/^Lançamentos$/,/^Orçamento$/]]]){await go(a,l);for(const t of tabs){await press(a,t);has(a,l+' '+t);}}
  await press(a,/Bloquear/);await a.until(()=>a.field('Senha local'));has(a,'bloqueio');ok(a);a.close();
  // Banco que não abre: a tela de erro também leva a nota.
  a=await boot(HTML,store);const real=store.idb.open;store.idb.open=()=>{throw Error('falha simulada');};await a.until(()=>a.field('Senha local'));a.set(a.field('Senha local'),PASS);await sleep(20);a.submit(a.d.querySelector('form'));
  await a.until(()=>/banco local não pôde ser aberto/.test(a.text()),20000);has(a,'banco indisponível');store.idb.open=real;
  assert.ok(seen.length>=30,String(seen.length));
  // A nota é da tela: impressão, Word e planilha são documentos da igreja.
  const css=[...a.d.querySelectorAll('style')].map(x=>x.textContent).join('');assert.match(css,/@media print\{[^}]*footer[^}]*\{display:none ?!important\}/);
  ok(a);},
async 'nota de autoria fica fora do Word e das planilhas'(){
  const a=await start();await a.put('atas',[{id:1,numero:'1',concilio:'C'}]);await a.put('atividades',[{id:1,nome:'Culto',data:'2026-05-01'}]);
  await go(a,'Livro de atas');await press(a,/Baixar DOCX/);await a.until(()=>a.downloads.length,20000);const {default:JSZip}=await import('jszip');const zip=await JSZip.loadAsync(Buffer.from(await a.downloads[0].blob.arrayBuffer()));for(const f of Object.values(zip.files))if(!f.dir)assert.ok(!/niskier/i.test(await f.async('string')),f.name);
  await go(a,'Atividades');await press(a,/Baixar Relatório Excel/);assert.ok(!/niskier/i.test(JSON.stringify(await sheet(a,1))));ok(a);},
};

const only=process.argv[2]&&process.argv[2]!=='todos'?process.argv[2]:null;
if(only){
  const list=Object.entries(scenarios).filter(([n])=>n===only||n.includes(only));if(!list.length){console.log('cenário não encontrado');process.exit(2);}
  try{await list[0][1]();console.log('ok   '+list[0][0]);process.exit(0);}catch(e){console.log('ERRO '+list[0][0]+'\n     '+String(e.message).slice(0,700));process.exit(1);}
}else{
  console.log('Arquivo: '+path.basename(HTML));const queue=Object.keys(scenarios);let failed=0;const total=queue.length;
  const worker=async()=>{for(let n;(n=queue.shift());)await new Promise(done=>{let out='';const p=spawn(process.execPath,[fileURLToPath(import.meta.url),n,HTML],{env:process.env});p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);const t=setTimeout(()=>p.kill('SIGKILL'),90000);p.on('close',c=>{clearTimeout(t);if(c)failed++;console.log(out.trim()||'ERRO '+n+' (sem resposta)');done();});});};
  await Promise.all(Array.from({length:Math.min(4,os.cpus().length)},worker));
  console.log(`${total-failed} de ${total} cenários aprovados.`);process.exit(failed?1:0);
}
