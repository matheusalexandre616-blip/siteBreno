# Site da Clínica Corpus · Nutrição Avançada

Projeto independente do site do Breno: nada aqui altera a pasta `public/` nem o Worker `sitebreno`.

- `public/`: o site (HTML, CSS e JS puros, sem build)
- `public/js/clinica.js`: **único arquivo de configuração** (WhatsApp de cada profissional, registros, horários, serviços e durações)
- `src/worker.js`: Worker do Cloudflare com a API de agendamento (Google Agenda por profissional)

## Publicar

```
cd clinica-corpus
npx wrangler deploy
```

Cria o Worker `clinica-corpus` (endereço `clinica-corpus.<conta>.workers.dev`). Sem variáveis, o agendamento roda em **modo demonstração**: mostra os horários do expediente, não grava nada e a confirmação vai pelo WhatsApp.

## Ativar a Google Agenda (uma agenda por profissional)

1. Cada profissional cria (ou usa) uma Google Agenda própria.
2. No Google Cloud: criar projeto, ativar **Google Calendar API**, criar uma **conta de serviço** e baixar a chave JSON.
3. Cada profissional compartilha a sua agenda com o e-mail da conta de serviço, com a permissão **"Fazer alterações nos eventos"**.
4. No Cloudflare (Worker `clinica-corpus` > Settings > Variables and Secrets):
   - `GOOGLE_SERVICE_ACCOUNT_JSON` (secret): conteúdo inteiro do JSON
   - `AGENDA_BRENO`, `AGENDA_VALERIA`, `AGENDA_ROBERTA`, `AGENDA_VIVIANE`: o ID de cada agenda (Configurações da agenda > "ID da agenda"; na agenda principal é o próprio Gmail)
   - Opcional, aviso automático no WhatsApp de cada profissional via CallMeBot: `CALLMEBOT_BRENO` = `5531999999999:APIKEY` (idem para os demais)

Profissional sem `AGENDA_*` continua em modo demonstração; os outros já funcionam de verdade.

## Como o agendamento funciona

1. Paciente escolhe profissional → serviço → dia no calendário mensal → horário.
2. A API consulta os horários ocupados (freeBusy) na agenda do profissional e só mostra o que está livre.
3. Ao confirmar, o evento é criado na agenda do profissional com nome, WhatsApp, serviço e observações (com checagem de conflito no último segundo).
4. A tela final abre o WhatsApp **do profissional** com a mensagem já escrita, e oferece "Adicionar à agenda Google" e arquivo .ics para iPhone.

WhatsApp de cada profissional: preencher `whatsapp` em `public/js/clinica.js` (formato `5531999999999`). Vazio = usa o da clínica.
