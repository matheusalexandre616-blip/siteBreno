// POST /api/agendar  { modalidade, data, hora, nome, telefone, email, objetivo, mensagem, consentimento, site }
import {
  getConfig, json, isDate, isTime, candidateSlots, removeBusy, busyFor,
  createEvent, slotInstant, googleConfigured, notifyBreno
} from "../_lib/agenda.js";

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ erro: "json_invalido" }, 400); }

  // honeypot anti-robô: humanos não preenchem o campo "site"
  if (b.site) return json({ ok: true });

  const modalidade = b.modalidade === "online" ? "online" : "presencial";
  const nome = clean(b.nome, 80);
  const telefone = clean(b.telefone, 25).replace(/[^\d+()\s-]/g, "");
  const email = clean(b.email, 120);
  const objetivo = clean(b.objetivo, 60);
  const mensagem = clean(b.mensagem, 600);

  const erros = [];
  if (!isDate(b.data)) erros.push("data");
  if (!isTime(b.hora)) erros.push("hora");
  if (nome.length < 3) erros.push("nome");
  if (telefone.replace(/\D/g, "").length < 10) erros.push("telefone");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) erros.push("email");
  if (b.consentimento !== true) erros.push("consentimento");
  if (erros.length) return json({ erro: "dados_invalidos", campos: erros }, 400);

  const cfg = getConfig(env);
  if (!candidateSlots(b.data, modalidade, cfg).includes(b.hora)) return json({ erro: "horario_indisponivel" }, 409);

  const quando = slotInstant(b.data, b.hora, cfg);
  const [y, m, d] = b.data.split("-");
  const dataBR = `${d}/${m}/${y}`;
  const rotulo = modalidade === "online" ? "On-line" : "Presencial";

  if (!googleConfigured(env)) {
    return json({ ok: true, demo: true, resumo: { data: dataBR, hora: b.hora, modalidade: rotulo } });
  }

  try {
    // confere de novo para evitar dois pacientes no mesmo horário
    const busy = await busyFor(b.data, env, cfg);
    if (!removeBusy(b.data, [b.hora], busy, cfg).length) return json({ erro: "horario_indisponivel" }, 409);

    const fim = new Date(quando.getTime() + cfg.duracaoMin * 60e3);
    const evento = await createEvent({
      summary: `Consulta ${rotulo}: ${nome}`,
      description: [
        `Paciente: ${nome}`,
        `WhatsApp/telefone: ${telefone}`,
        email && `E-mail: ${email}`,
        objetivo && `Objetivo: ${objetivo}`,
        mensagem && `Observações: ${mensagem}`,
        "",
        "Agendado pelo site."
      ].filter(v => v !== false && v !== "").join("\n"),
      location: modalidade === "presencial" ? (env.ENDERECO_CONSULTORIO || "") : "On-line (enviar link da videochamada)",
      start: { dateTime: quando.toISOString(), timeZone: cfg.tz },
      end: { dateTime: fim.toISOString(), timeZone: cfg.tz },
      colorId: modalidade === "online" ? "7" : "10",
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 60 }, { method: "popup", minutes: 1440 }] }
    }, env);

    const aviso = await notifyBreno(
      `Nova consulta agendada pelo site\n${rotulo} - ${dataBR} às ${b.hora}\n${nome}\nContato: ${telefone}` +
      (objetivo ? `\nObjetivo: ${objetivo}` : ""),
      env
    );

    return json({ ok: true, id: evento.id, aviso, resumo: { data: dataBR, hora: b.hora, modalidade: rotulo } });
  } catch (e) {
    console.error(e);
    return json({ erro: "agenda_indisponivel" }, 502);
  }
}
