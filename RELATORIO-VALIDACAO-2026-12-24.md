# Gestão Igreja 2.0 — relatório de entrega
**24 de dezembro de 2026** · Base GitHub: `rodrigoniskier/igreja-gerenciador` `dae2a7a2f0bfdee2004f9ed7b8cedd233d0f8445`.

## Entregas
- EBD: classes, matrículas, chamada nominal, visitantes, Bíblias, oferta, histórico imutável por aula, indicadores e relatórios. Histórico agregado anterior preservado em tabela separada.
- Tesouraria: despesas/receitas, categorias, relatórios temporais, planilhas, projeções do ano subsequente por cenário, hipóteses e ajustes explícitos, realizado vs planejado.
- Onboarding e identidade: nome, conta de referência Google, logo, banner, quatro cores, densidade, menu superior/lateral e dados para minutas genéricas.
- Backup: 10 tabelas, identidade/imagens, senha separada, AES-256-GCM/PBKDF2 SHA-256 com 600.000 iterações, validação estrutural, prévia e restauração atômica. Legado compatível; não existe autenticação OAuth ou upload automático.
- Portabilidade: arquivo HTML único e autônomo, sem CDN ou instalações da aplicação; licença de bibliotecas incluída. Navegador local persiste o banco; backup permite mover dados.
- Mantidos os módulos de Secretaria, Atividades e Livro de atas. Removidos exemplos pessoais/institucionais fixos dos padrões e criada identidade genérica. Atualizado parser XLSX para 0.20.3.

## Verificação
- ESLint: aprovado.
- 18 testes automatizados Node: todos aprovados.
- Build Vite e etapa de empacotamento: aprovados (aviso não bloqueante de chunk grande, intencional).
- EBD Chromium 390px: cadastro, tentativa de duplicação, matrícula, chamada, legado, 50% e correção para 100%, XLSX, recarga e proteção contra exclusão de histórico: aprovado.
- Backup unitário, integração Dexie (incluindo rollback quando ocorre falha), UI Chromium e HTML distribuível: aprovados.
- Teste integrado do arquivo distribuível real `file://` com Chromium Linux 158, rede offline: onboarding, senha, imagens, menu, EBD, download XLSX, receitas e despesas, resultado R$ 101,25 em cenário fictício, orçamento 2027, backup criptografado, rejeição da senha incorreta, restauração do perfil, recarga e persistência do orçamento; viewport 1366 e 390px, sem erros JavaScript ou solicitações HTTP: aprovado.
- Nenhum registro real de igreja, credencial, backup pessoal ou dado de membro foi utilizado. Nenhum deploy público realizado. O original continua arquivado, sem alteração.
- Não verificado: sincronização efetiva na conta Drive de um usuário, instalação em outros SOs/navegadores, lançamento comercial, auditoria independente de segurança/privacidade. Recomenda-se piloto fictício e teste em ambiente protegido antes de dados reais. A senha local protege somente a interface, não o banco em repouso.

## Arquivo
Baixe `Gestao-Igreja-2.0.html` e abra com navegador atualizado. O código-fonte completo acompanha a entrega separadamente para continuidade; o usuário não precisa instalar nada nem abrir o ZIP para executar o aplicativo.
c0efe2b76ee08f8053ddc2a8ba1d44e5290aa0b96c21f472bdf75eb217575954  release/Gestao-Igreja-2.0.html
