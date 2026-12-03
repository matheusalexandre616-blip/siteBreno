// Gera clinica-corpus/src/portal-provisorio.js: hash da senha provisória pedida pelo responsável da clínica
// para o primeiro acesso dos profissionais (usuário = primeiro nome). A troca é obrigatória no primeiro login
// e a senha provisória só é aplicada a quem ainda não tem senha própria.
//   node clinica-corpus/ferramentas/senha-provisoria-profissionais.mjs <senha> breno valeria roberta viviane
import { writeFileSync } from "node:fs";
import { hashSenha } from "../src/portal-cripto.js";
const [senha, ...slugs] = process.argv.slice(2);
if (!senha || !slugs.length) { console.error("uso: <senha> <slug...>"); process.exit(1); }
const hashes = {}; for (const s of slugs) hashes[s] = await hashSenha(senha);
writeFileSync(new URL("../src/portal-provisorio.js", import.meta.url),
  `// Senha provisória dos profissionais (só o hash). Aplicada uma única vez, apenas a quem ainda não tem senha,\n` +
  `// e o sistema obriga a troca no primeiro acesso. Gerado por ferramentas/senha-provisoria-profissionais.mjs.\n` +
  `export const PROVISORIO = { versao: "v1", hashes: ${JSON.stringify(hashes, null, 2)} };\n`);
console.log("ok");
