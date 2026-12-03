// Corpus Connect · envio de e-mail (verificação de cadastro e recuperação de senha)
//
// Precisa de um domínio próprio da clínica e de um provedor de e-mail. Suportado: Resend (resend.com).
// Secrets no Cloudflare (Worker > Settings > Variables and Secrets):
//   RESEND_API_KEY   chave da API do Resend
//   EMAIL_REMETENTE  ex.: "Clínica Corpus <nao-responda@clinicacorpus.com.br>" (domínio verificado no Resend)
// Sem esses secrets o sistema funciona sem e-mail: cadastros aguardam aprovação da administração
// e a redefinição de senha é feita por link gerado pela administração.

export const emailAtivo = env => Boolean(env.RESEND_API_KEY && env.EMAIL_REMETENTE);

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export async function enviarEmail(env, { para, assunto, titulo, texto, botao, link }) {
  if (!emailAtivo(env)) return false;
  const html = `<!doctype html><html><body style="margin:0;background:#F3F6FB;font-family:Arial,sans-serif;color:#0A1F4D">
<div style="max-width:520px;margin:0 auto;padding:28px 18px"><div style="background:#0A1F4D;color:#fff;border-radius:14px 14px 0 0;padding:18px 22px;font-weight:700">Clínica Corpus · Nutrição Avançada</div>
<div style="background:#fff;border-radius:0 0 14px 14px;padding:24px 22px"><h1 style="font-size:20px;margin:0 0 12px">${esc(titulo)}</h1>
<p style="line-height:1.55;color:#4A5A7A">${esc(texto)}</p>
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#1F5FD6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:700;display:inline-block">${esc(botao)}</a></p>
<p style="font-size:12px;color:#7887A3">Se você não pediu isto, ignore este e-mail. O link expira e só pode ser usado uma vez.</p></div></div></body></html>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_REMETENTE, to: [para], subject: assunto, html, text: `${titulo}\n\n${texto}\n\n${botao}: ${link}` })
  });
  if (!r.ok) { console.error("email_falhou", r.status); return false; }
  return true;
}
