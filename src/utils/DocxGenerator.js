import { Document, Packer, Paragraph, TextRun, AlignmentType, PageOrientation } from 'docx';
import { saveAs } from './download.js';
import { cleanText, safeFilename } from './text.js';

const BLANK = '__________';
/** Texto corrido: a ata não tem parágrafos; linhas da pauta viram itens separados por ponto e vírgula. */
export function flow(value, blank = BLANK) {
  const lines = cleanText(value).split('\n').map(s=>s.trim()).filter(Boolean);
  if (!lines.length) return blank;
  return lines.map((s,i)=>i<lines.length-1 && !/[.;:,!?]$/.test(s) ? s+';' : s).join(' ');
}
const noStop = text => text.replace(/[\s.;,]+$/,'') || BLANK;
export function ataText(data) {
  const f = (key) => noStop(flow(data[key]));
  const title = `ATA Nº ${f('numero')} - DA REUNIÃO DO ${noStop(flow(data.concilio,'Órgão responsável')).toLocaleUpperCase('pt-BR')}`;
  const body = `, ${f('data_extenso')}, às ${f('hora_inicio')}, ${f('local')}. ` +
    `${f('presenca')}, reúnem-se para deliberações dos assuntos que compõem a pauta: ${f('pauta')}. ` +
    `No momento devocional, é registrada reflexão bíblica no texto base de ${f('texto_biblico')}, seguida de uma oração por ${f('oracao_inicio')}. ` +
    `Encerrado o momento devocional, passa-se aos assuntos pautados para a reunião, como segue: ${f('deliberacoes')}. ` +
    `Não havendo mais nada a ser tratado, encerra-se a reunião às ${f('hora_fim')}, com oração por ${f('oracao_fim')}, da qual lavro a presente Ata, que vai por mim datada e assinada.`;
  return { title, body, place: f('cidade_data')+'.', signature: f('assinatura_secretario') };
}

export async function generateAtaDocx(data) {
  const text = ataText(data);
  const run = (value, bold=false) => new TextRun({ text: value, bold, font: 'Arial', size: 24 });
  const right = child => new Paragraph({ alignment: AlignmentType.RIGHT, children: [child] });
  const doc = new Document({
    title: text.title,
    sections: [{
      // Margens de 3 cm
      properties: { page: { margin: { top: 1701, bottom: 1701, left: 1701, right: 1701 }, orientation: PageOrientation.PORTRAIT } },
      children: [
        new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 360 }, children: [run(text.title, true), run(text.body)] }),
        new Paragraph({ text: '', spacing: { before: 800 } }),
        right(run(text.place)), right(run(text.signature, true)), right(run('Responsável pela secretaria')),
      ],
    }],
  });
  saveAs(await Packer.toBlob(doc), `Minuta_Ata_${safeFilename(data.numero, 'sem-numero')}.docx`);
}
