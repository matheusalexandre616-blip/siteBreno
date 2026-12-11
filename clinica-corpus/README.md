# Site da Clínica Corpus · Nutrição Avançada

Hoje publicado junto com o site do Breno, no mesmo Worker `sitebreno`, no caminho **/clinica/**
(https://sitebreno.matheusalexandre616.workers.dev/clinica/). O site do Breno continua na raiz.

- `public/clinica/`: o site (HTML, CSS e JS puros, sem build)
- `public/clinica/js/clinica.js`: **único arquivo de configuração** (WhatsApp de cada profissional, registros, horários, serviços e durações)
- `clinica-corpus/src/worker.js`: API de agendamento (Google Agenda por profissional). O Worker do Breno (`src/worker.js`) repassa `/clinica/api/*` para ela.

## Publicar

Automático: todo merge na `main` publica os dois sites.

Para separar no futuro (Worker e domínio próprios): `cd clinica-corpus && npx wrangler deploy` cria o Worker `clinica-corpus` servindo `public/clinica/` na raiz.

Sem variáveis do Google, o agendamento roda em **modo demonstração**: mostra os horários do expediente, não grava nada e a confirmação vai pelo WhatsApp.

## Ativar a Google Agenda (uma agenda por profissional)

1. Cada profissional cria (ou usa) uma Google Agenda própria.
2. No Google Cloud: criar projeto, ativar **Google Calendar API**, criar uma **conta de serviço** e baixar a chave JSON.
3. Cada profissional compartilha a sua agenda com o e-mail da conta de serviço, com a permissão **"Fazer alterações nos eventos"**.
4. No Cloudflare (Worker `sitebreno` > Settings > Variables and Secrets):
   - `GOOGLE_SERVICE_ACCOUNT_JSON` (secret): conteúdo inteiro do JSON
   - `AGENDA_BRENO`, `AGENDA_VALERIA`, `AGENDA_ROBERTA`, `AGENDA_VIVIANE`: o ID de cada agenda (Configurações da agenda > "ID da agenda"; na agenda principal é o próprio Gmail)
   - Opcional, aviso automático no WhatsApp de cada profissional via CallMeBot: `CALLMEBOT_BRENO` = `5531999999999:APIKEY` (idem para os demais)

Profissional sem `AGENDA_*` continua em modo demonstração; os outros já funcionam de verdade.

## Como o agendamento funciona

1. Paciente escolhe profissional → serviço → dia no calendário mensal → horário.
2. A API consulta os horários ocupados (freeBusy) na agenda do profissional e só mostra o que está livre.
3. Ao confirmar, o evento é criado na agenda do profissional com nome, WhatsApp, serviço e observações (com checagem de conflito no último segundo).
4. A tela final abre o WhatsApp **do profissional** com a mensagem já escrita, e oferece "Adicionar à agenda Google" e arquivo .ics para iPhone.

WhatsApp de cada profissional: preencher `whatsapp` em `public/clinica/js/clinica.js` (formato `5531999999999`). Vazio = usa o da clínica.

## Tabelas de alimentos, equivalentes e balança (portal do profissional)

- **Tabelas de alimentos** (`#alimentos`, código em `public/clinica/portal/tabelas.js`): TACO 4ª edição completa (NEPA/UNICAMP, 591 alimentos com macro e micronutrientes, em `taco.js`, conferida linha a linha com o CSV público), o banco de referência da Corpus (`alimentos.js`) e os alimentos e medidas caseiras do profissional. Cada alimento aceita várias medidas caseiras; no plano, quantidade × medida calcula os gramas.
- **Importar planilha** (`#alimentos/importar`): CSV ou colar do Excel/Google Planilhas. Alimentos (`nome;grupo;kcal;carboidratos;proteinas;lipidios;fibras;medida;gramas;fonte`) ou equivalentes (`grupo;alimento;medida;gramas[;kcal;carboidratos;proteinas;lipidios]`). Serve para trazer a tabela que o profissional já usa e tem direito de usar (por exemplo a de um livro). Não há dados de livros no repositório. Rota de servidor: `POST /clinica/api/portal/prof/biblioteca/lote` (até 400 itens ou ~60 KB por chamada, só tipos `alimento` e `medida`).
- **Equivalentes** (`#alimentos/equivalentes`): tabela padrão CALCULADA pelo sistema (gramas de cada alimento do banco que dão a energia de referência da porção; macros do grupo = média da lista) ou a tabela própria do profissional (tipo de biblioteca `equivalentes`). O plano por equivalentes mostra a grade "Refeições do planejamento" (refeições × grupos, com PTN/LIP/CHO/kcal somados na hora) e guarda em `conteudo.eqTab` uma cópia dos grupos usados, que o paciente e o PDF usam.
- **Balança Bluetooth** (`public/clinica/portal/balanca.js`): Web Bluetooth com os serviços padrão Weight Scale (0x181D) e Body Composition (0x181B). Funciona no Chrome/Edge (Android, Windows, Mac). Safari do iPhone/iPad não tem Web Bluetooth: lá o peso é digitado na mesma janela. Balanças de cozinha com protocolo próprio do fabricante não conectam. Botão ao lado dos gramas no plano e do peso na avaliação.
- **Prescrição de manipulados**: novo tipo `manipulado` (fórmulas com ativos e doses, forma, quantidade, excipiente, posologia), liberável ao paciente. O sistema não sugere doses.
- Testes: `TESTE_R=demo node --test clinica-corpus/testes/tabelas.test.mjs` depois de `portal.test.mjs`.
- Motor de porções e trocas por equivalente: `public/clinica/portal/motor-porcoes.js` (funções puras). Regras, SQL/TypeScript de referência e checklist de validação em `clinica-corpus/docs/motor-porcoes.md`. Testes unitários: `node --test clinica-corpus/testes/motor.test.mjs` (sem servidor).
- Diário do paciente com alimentos (tabela, refeição do plano ou foto), kcal e macros do dia contra a meta do plano, água, passos e resumo de 7 dias: `public/clinica/portal/diario-resumo.js` e `paciente-nutri.js`. Metas de água e passos e o cardápio de 7 dias (trocas de equivalentes, `cardapioSemana` no motor) ficam no plano. Foto do prato com IA: `clinica-corpus/src/foto-ia.js`, desligada até o admin ligar em Mensagens e integrações (precisa de `ANTHROPIC_API_KEY`); a IA só lista alimentos e gramas para o paciente conferir. Bioimpedância completa (músculo, óssea, proteína, idade metabólica, impedância) com leitura do serviço Bluetooth de composição corporal. Testes: `diario.test.mjs` (wrangler com `--var ANTHROPIC_API_KEY:ak-teste --var TESTE_API_BASE:http://127.0.0.1:8799`).
- Central de exames: `clinica-corpus/src/exames-fluxo.js` (tabelas `exam_flow` e `exam_uploads`; etapas solicitado → agendado → coletado → laudo → análise → resultados → concluído) e `public/clinica/portal/exames-central.js` (paciente: Meus exames; profissional: Central de exames e faixa de pedidos na aba Exames). O laudo enviado pelo paciente fica em `documents` (categoria exames) e só o profissional dono do pedido o abre. Resultados com `pedidoId` avançam o pedido. Testes: `exames.test.mjs` e `exames-lembretes.test.mjs` (SQLite em memória). Lembretes diários pelo alarme (pedido parado 7 dias, coleta vencida, laudo não enviado em 4 dias, laudo sem análise em 3 dias), no máximo um a cada 5 dias por pedido, só dentro do portal.
