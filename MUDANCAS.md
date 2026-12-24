# Gestão Igreja 2.1 — o que mudou desde a 2.0

24 de dezembro de 2026. O banco de dados tem o mesmo formato da 2.0, e os backups da 2.0 e da versão original continuam abrindo.

## Edição 2.1.1

- Nota de autoria no rodapé de todas as telas: "Desenvolvido por Rodrigo Niskier | contato: niskier.rodrigo@gmail.com". Ela não sai em impressões, nas atas em Word nem nas planilhas, que são documentos da igreja.

## Erros graves corrigidos

1. **Ata alterada por engano.** Quem abria uma atividade para editar e ia para o Livro de atas sem salvar continuava "editando" o mesmo número. Ao salvar, os dados da atividade entravam na ata daquele número. O erro já existia na versão original.
2. **Aniversários trocados na importação de CSV.** 10/05/1980 era gravado como 5 de outubro. Acentos de arquivos UTF-8 saíam quebrados ("JoÃ£o") e telefones perdiam o zero inicial.
3. **Dados perdidos em silêncio na importação.** Colunas como "Data de Nascimento" e "Função" eram ignoradas sem aviso, e datas em texto sumiam da ficha. Agora são reconhecidas, e o programa lista antes o que não vai entrar.
4. **Backup impossível para quem vinha da versão original com um campo repetido.** A versão original permite criar o mesmo campo duas vezes; a 2.0 recusava o backup inteiro por isso.

## Erros médios corrigidos

5. Ficha com cargo fora da lista (por exemplo, "Evangelista") não podia ser salva sem trocar o cargo.
6. Texto digitado se perdia sem aviso ao trocar de página, bloquear ou fechar a aba.
7. Não havia como trocar a senha local. Agora há, em "Campos e importação".
8. Um único registro defeituoso deixava a página toda em branco.
9. A ata em Word saía com "undefined" nos campos vazios e, com certos caracteres colados de outros programas, com conteúdo inválido para o Word.
10. A planilha de Atividades não era gerada se um texto passasse de 32.767 caracteres.
11. Dois envios seguidos em "Salvar" criavam dois registros em Secretaria, Atividades e Atas.
12. "Energia" e "energia" apareciam como categorias separadas nos relatórios e no orçamento.
13. Relatório de vários anos somava janeiro de um ano com janeiro do outro.
14. Valores como 1.234,56 e R$ 10,00 eram recusados.
15. Não dava para criar campos com nomes comuns, como "E-mail", "Nº RG" ou "2º telefone".
16. Nome só com espaços era aceito.
17. Bibliotecas com falhas conhecidas: a verificação do npm acusava 20 pacotes, 2 deles dentro do programa. Agora acusa zero.

## Erros leves corrigidos

18. A busca de membros não achava "João" digitando "joao", e a lista não vinha em ordem alfabética.
19. A confirmação ao salvar a identidade visual sumia quando o nome mudava.
20. Orçamentos salvos não podiam ser excluídos nem abertos com um clique.
21. O percentual do orçamento errava 1 centavo em casos raros (71 em 3 milhões de contas simuladas).
22. Nomes de arquivo com barras e data do backup no fuso errado depois das 21h.
23. No Firefox com o arquivo no disco C:, o menu não marcava a página atual.
24. Escolha de colunas do relatório e botão de planilha não funcionavam pelo teclado; campos sem rótulo ligado.
25. Planilhas exportadas com nomes internos de campos e datas em texto. Agora usam os nomes do formulário e datas de verdade.

## Novidades pequenas

- Lembrete na página inicial quando não há backup ou o último tem 7 dias ou mais.
- Campos do tipo lista de opções e texto longo.
- Busca em lançamentos, atividades e atas quando há mais de 10 registros.
- Aviso ao cadastrar um nome ou uma ata que já existe.

## Escolhas que fiz e que você pode mudar

- 1.500 em um valor significa mil e quinhentos reais. Valores antigos gravados com três casas continuam marcados para revisão, sem conversão automática.
- Na importação, mesmo nome com a mesma data de nascimento, ou sem data em um dos lados, conta como a mesma pessoa e não entra de novo.
- As listas mostram 100 linhas por vez na tela; a impressão e o Excel levam todas.
- Campos vazios da ata saem como uma linha para preencher. O texto fixo teve pequenas correções de português ("oração por" no lugar de "oração pelo").
