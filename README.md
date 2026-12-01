# Site Breno Freitas

Site estático em `public/` + Worker (`src/worker.js`) que serve a API de agendamento (Google Agenda):

- `GET /api/mes?mes=AAAA-MM&modalidade=presencial|online` disponibilidade do mês inteiro (uma consulta ao Google)
- `GET /api/horarios?data=AAAA-MM-DD&modalidade=...` horários livres de um dia
- `POST /api/agendar` cria o evento na agenda e avisa o Breno

Deploy: `npx wrangler deploy`.

CSS: o Tailwind é compilado em `public/css/site.css`. Depois de mudar classes no HTML, rode:

    npx tailwindcss@3.4.17 -c tailwind.config.js -i src/tailwind.css -o public/css/site.css --minify
