# Gestão Igreja — versão portátil 2.1

Aplicativo de gestão eclesiástica local, em português, derivado do projeto Gestão Igreja de Rodrigo Niskier Ferreira Barbosa (repositório `rodrigoniskier/igreja-gerenciador`, commit original `dae2a7a2f0bfdee2004f9ed7b8cedd233d0f8445`). O que mudou em relação à 2.0 está em `MUDANCAS.md`.

## Começar

1. Baixe **Gestao-Igreja-2.1.html** para uma pasta do computador e abra com Chrome ou Edge atualizado. Não abra na prévia do Drive. Não precisa instalar nada nem ter internet.
2. Na primeira vez, crie uma senha local com pelo menos 12 caracteres e guarde-a em um gerenciador de senhas. Depois informe o nome da igreja, o e-mail Google de referência e, se quiser, logotipo, banner, cores e dados para as atas.
3. Use **Secretaria** para membros, **EBD** para classes, alunos e chamadas, **Tesouraria** para lançamentos e orçamento, **Atividades** e **Livro de atas** para registros e minutas.
4. Faça backup antes de usar dados reais e pelo menos uma vez por semana. A página inicial lembra quando passam 7 dias sem backup.

## Vindo da versão 2.0

1. Na 2.0, abra **Backup e restauração** e baixe um backup protegido.
2. Abra o arquivo da 2.1 no mesmo navegador. O banco tem o mesmo formato, então os dados costumam aparecer direto, com a mesma senha.
3. Se não aparecerem (alguns navegadores separam os dados por arquivo), restaure o backup feito no passo 1.
4. Só apague o arquivo da 2.0 depois de conferir os dados na 2.1.

O backup sem senha da versão original também continua aceito.

## Como usar

### Secretaria
- A busca encontra nomes com ou sem acento. "Baixar Tudo" gera uma planilha com todos os campos.
- **Importar planilha** (em "Campos e importação"): aceita XLSX, XLS e CSV. A primeira aba precisa de uma coluna de nome. Datas como 10/05/1980 são lidas como dia/mês/ano. Quem já está no cadastro (mesmo nome e mesma data de nascimento, ou data ausente em um dos lados) não entra de novo. Antes de gravar, o programa mostra quantas pessoas entram, quais colunas ficam de fora e quais datas não foram entendidas.
- Você pode criar campos, inclusive listas de opções.

### EBD
- Uma chamada por classe e data. A lista de matriculados do dia fica guardada na aula.
- Frequência é a soma das presenças de matriculados dividida pela soma das matrículas de cada aula. Visitantes não entram na conta.
- A oferta anotada na EBD não vira lançamento na Tesouraria.

### Tesouraria
- Valores podem ser escritos como 1.234,56, 1234,56 ou R$ 1.500. **1.500 significa mil e quinhentos reais.**
- "Energia" e "energia" contam como a mesma categoria.
- Se o período do relatório tiver mais de um ano, cada mês aparece com o seu ano.
- Orçamento do ano seguinte por cenário: histórico × (1 + variação) + ajuste. Não há previsão automática. Os relatórios são gerenciais e não substituem a contabilidade oficial.

### Atas
- O botão DOCX gera uma minuta. Campos vazios saem como uma linha para preencher. Revise e aprove antes de usar.

### Backup
- Arquivo criptografado com senha própria (AES-256-GCM, PBKDF2-SHA256 com 600.000 repetições). Sem a senha, o backup não abre e não há recuperação.
- Restaurar **substitui** os dados; não mistura. Faça um backup do estado atual antes.
- O programa não envia nada ao Google Drive. Suba o arquivo você mesmo e confira o envio.

### Segurança
- A senha local bloqueia a tela, mas **não criptografa o banco do navegador**. Use uma conta de computador restrita e disco criptografado.
- Dados de membros revelam religião e são sensíveis pela LGPD. Guarde só o necessário e não deixe planilhas exportadas em pastas públicas.
- É um programa para um computador por vez, sem sincronização entre usuários.

## Desenvolvimento

- `npm ci`, `npm run lint`, `npm test`, `npm run build:portable` e `npm run test:portable`. O último abre o HTML final em um navegador simulado (jsdom) e percorre os módulos.
- `tests/portable_e2e.py` percorre o arquivo em um Chromium real (precisa de Playwright e Pillow).
- SheetJS 0.20.3 vem do endereço oficial `cdn.sheetjs.com`, porque a versão do npm é antiga e tem falhas conhecidas.
- O banco continua na versão 8 do Dexie, igual à 2.0.
- Licenças das bibliotecas: `THIRD-PARTY-NOTICES.txt` e dentro do próprio HTML.
