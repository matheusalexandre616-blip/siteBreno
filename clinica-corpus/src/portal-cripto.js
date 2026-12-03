// Hash de senha usado pelo portal (Worker) e pela ferramenta que gera as senhas provisórias (Node).
// PBKDF2-SHA256 encadeado: 6 rodadas de 100.000 iterações (o Workers limita cada chamada a 100.000),
// totalizando 600.000 iterações, o mínimo recomendado pela OWASP para PBKDF2-SHA256.
const RODADAS = 6, ITER = 100000;
const enc = new TextEncoder();
const b64 = buf => { let s = ""; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b); return btoa(s); };

export async function hashSenha(senha, sal = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey("raw", enc.encode(senha.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  let prev = new Uint8Array(0), bits;
  for (let r = 0; r < RODADAS; r++) {
    const s = new Uint8Array(sal.length + 1 + prev.length);
    s.set(sal); s[sal.length] = r; s.set(prev, sal.length + 1);
    bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: s, iterations: ITER }, key, 256));
    prev = bits;
  }
  return `pbkdf2c${RODADAS}$${b64(sal)}$${b64(bits)}`;
}
