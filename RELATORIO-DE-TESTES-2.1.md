# Gestão Igreja 2.1 — relatório de testes

24 de dezembro de 2026. Somente dados fictícios. Arquivo testado: `Gestao-Igreja-2.1.html`, 1.413.214 bytes (edição 2.1.1, com a nota de autoria),
sha256 `88b5e7dcc902441a5647bcdf9b5ffd1c904f82fe6f464b5f35fc41e78e3da5a1`.

## Conferência da entrega 2.0

- O sha256 do HTML 2.0 é o que está no relatório da 2.0.
- Os 18 testes da 2.0, a checagem de código e a montagem do HTML passam aqui.
- O teste da 2.0 em Chromium real não foi repetido: não há navegador real neste ambiente.
- Na data dos testes, o repositório `igreja-gerenciador` estava arquivado e guardava a versão original, sem o código da 2.0.

## Resultado da 2.1

| Verificação | Resultado |
|---|---|
| Testes de cálculo, datas, importação, planilha, backup e atas | 33 de 33 |
| Cenários no HTML final | 17 de 17 |
| Nota de autoria nas telas de senha, configuração inicial, bloqueio, erro do banco e nos 9 módulos, com o menu ao lado e no topo | aprovado |
| Nota de autoria ausente do Word e da planilha de Atividades | aprovado |
| Dados criados na 2.0 abertos na 2.1, com a mesma senha | aprovado |
| Backup criptografado da 2.0 restaurado na 2.1 | aprovado |
| Backup sem senha e senha da versão original | aprovado |
| Ata em Word aberta no LibreOffice | aprovado |
| Planilha aberta por outra biblioteca (openpyxl) | aprovado |
| Checagem de código (ESLint) | sem erros |
| Falhas conhecidas nas bibliotecas (npm audit) | zero; eram 20 pacotes |
| Pedidos à internet durante os cenários | zero |

Os testes de cálculo e importação também passam nos fusos UTC, São Paulo, Lisboa, Tóquio e Kiritimati.

Os cenários abrem o arquivo final em um navegador simulado (jsdom) com banco simulado. Isso verifica o comportamento, **não a aparência**.

## Desempenho

Mesma máquina, mesmo navegador simulado, uma medição por item. Servem para comparar as versões, não para prever o tempo no seu computador.

| Situação | 2.0 | 2.1 |
|---|---|---|
| Abrir relatórios com 5.000 lançamentos | 436 ms | 99 ms |
| Abrir a lista de 5.000 lançamentos | 1.228 ms | 53 ms |
| Cada tecla no formulário de lançamento | 257 ms | 7 ms |
| Abrir a lista de 5.000 membros | 312 ms | 22 ms |
| Abrir a EBD com 400 alunos e 600 aulas | 141 ms | 66 ms |
| Abrir um backup de 30 MB | 2.319 ms | 428 ms |

O tamanho do arquivo ficou praticamente igual: 1.404.843 bytes antes, 1.413.214 agora.

## O que não foi testado

- **Aparência em navegador real**, no computador e no celular: cores, alinhamento, impressão e PDF.
- Chrome e Edge no Windows, Firefox, Safari e macOS.
- Botão "Salvar em pasta escolhida", preparo de logotipo e banner, e sincronização com o Google Drive.
- Leitor de tela e uso só com o teclado em todas as páginas.
- `tests/portable_e2e.py` foi atualizado para o arquivo novo, mas não foi executado.

## Sobre a biblioteca de planilhas

O endereço oficial do SheetJS está bloqueado neste ambiente. Para montar o HTML, reaproveitei o código do SheetJS 0.20.3 que já estava dentro do HTML 2.0. O código-fonte entregue continua apontando para o endereço oficial, e a instalação completa a partir dele não foi testada aqui.

## O que continua valendo

- A senha local bloqueia a tela, mas não criptografa o banco do navegador.
- O botão Voltar do navegador não mostra o aviso de texto não salvo.
- É um programa para um computador por vez.
- Antes de usar com dados reais ou vender, faça um piloto fictício nos computadores de destino e uma avaliação de privacidade.
