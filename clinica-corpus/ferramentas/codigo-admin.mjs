// Gera o CÓDIGO DE USO ÚNICO para criar a primeira conta de administrador do Corpus Connect
// e grava só o hash dele em clinica-corpus/src/portal-seed.js. O código aparece apenas no terminal:
// entregue em particular ao responsável pela clínica. Depois que a conta é criada, o código deixa de valer.
//
//   node clinica-corpus/ferramentas/codigo-admin.mjs [dias_de_validade=14]
//
// Alternativa sem commit: gere o hash e cadastre no Cloudflare como secret ADMIN_SETUP_HASH.
import { writeFileSync } from "node:fs";
import { hashSenha } from "../src/portal-cripto.js";

const dias = Number(process.argv[2] || 14);
const alfa = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const bloco = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), x => alfa[x % 32]).join("");
const codigo = `CC-${bloco()}-${bloco()}-${bloco()}-${bloco()}`; // 80 bits
const expira = new Date(Date.now() + dias * 864e5).toISOString();
writeFileSync(new URL("../src/portal-seed.js", import.meta.url),
  `// Código de uso único da primeira conta de administrador (gerado por ferramentas/codigo-admin.mjs).\n` +
  `// Contém só o hash PBKDF2 (600.000 iterações) de um código aleatório de 80 bits; nunca o código.\n` +
  `// Vale até ${expira.slice(0, 10)} e só funciona enquanto não existir nenhum administrador.\n` +
  `export const ADMIN_SETUP = ${JSON.stringify({ hash: await hashSenha(codigo), expira }, null, 2)};\n`);
console.log(codigo);
