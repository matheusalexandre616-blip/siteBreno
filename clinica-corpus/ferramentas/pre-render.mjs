// Gera o HTML inicial (equipe, guia, agenda, palco, rodapé) dentro de public/clinica/index.html,
// para que a página já abra preenchida antes do JavaScript rodar.
// Uso: na raiz do repo, `cd public/clinica && python3 -m http.server 8765` e depois
//      `node clinica-corpus/ferramentas/pre-render.mjs` (requer Playwright).
// Rode sempre que mudar profissionais ou textos em js/clinica.js.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ARQ = new URL("../../public/clinica/index.html", import.meta.url);
const IDS = ["heroEquipe", "guiaOps", "equipeGrid", "eqPontos", "agdProfs", "rodEquipe", "guiaRes"];
const URL_LOCAL = process.argv[2] || "http://localhost:8765/";

const b = await chromium.launch();
const pg = await b.newPage();
await pg.goto(URL_LOCAL, { waitUntil: "domcontentloaded" });
await pg.waitForSelector("#equipeGrid .pf");
const htmls = await pg.evaluate(ids => Object.fromEntries(ids.map(id => [id, document.getElementById(id).innerHTML])), IDS);
await b.close();

let s = readFileSync(ARQ, "utf8");
for (const id of IDS) {
  let h = htmls[id].trim()
    .replace(/(data-disp="[^"]+"><i><\/i><span>)[^<]*/g, "$1Horários livres esta semana")
    .replace(/ title="Próximo horário livre: [^"]*"/g, "").replace(/ class="on"/g, "").replace(/ hidden=""/g, "");
  const re = new RegExp(`(id="${id}"[^>]*>)(?:<!--pre-->[\\s\\S]*?<!--/pre-->)?(</div>)`);
  if (!re.test(s)) throw new Error("container não encontrado: " + id);
  s = s.replace(re, (_, a, z) => `${a}<!--pre-->${h}<!--/pre-->${z}`);
}
writeFileSync(ARQ, s);
console.log("ok", IDS.map(id => `${id}:${htmls[id].length}`).join(" "));
