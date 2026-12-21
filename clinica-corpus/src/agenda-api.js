// ============================================================================
// CORPUS INTELLIGENCE · API da agenda (Fase 1) para profissional e recepção/admin
// Rotas /clinica/api/portal/agenda/*. O profissional só vê e altera a própria agenda.
// A administração vê todas, sem conteúdo clínico.
// ============================================================================

import {
  SITUACOES, CANAIS, ABERTAS, TRANSICOES, regras, duracao, intervalo, nomeServico, janelas, conflito, livres, toMin, fromMin,
  criarConsulta, remarcar, mudarSituacao, icsConsulta, linkGoogle, linkConvite, reprocessar, rotuloTarefa
} from "./agenda-motor.js";
import { instante } from "../../public/clinica/js/slots.js";
import { telePub } from "./teleconsulta.js";
import { preConsultaPub, preConsultaFeita } from "./pre-consulta.js";

const dataOk = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + "T12:00:00Z"));
const horaOk = h => typeof h === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(h);
const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const isId = s => typeof s === "string" && /^[0-9a-z-]{8,40}$/.test(s);
const semAcento = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const hojeBR = (desloc = 0) => new Date(Date.now() - 3 * 3600e3 + desloc * 864e5).toISOString().slice(0, 10);
const somaDias = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const DISC = { nutricao: "Nutrição", psicanalise: "Psicanálise", outra: "Outra" };

export async function agendaApi(db, u, rota, met, b, url, origem, falha) {
  const admin = u.role === "admin";
  if (!admin && u.role !== "professional") { db.audit(u, "acesso_negado", { tipo: "rota", id: "agenda", resultado: "negado" }); falha("proibido", 403); }
  const eu = admin ? null : db.prof(u.id);
  const podeEditar = admin || eu.permissoes.includes("agenda.editar");
  const exigeEdicao = () => { if (!podeEditar) db.pode(u, "agenda.editar"); };
  const todosProfs = () => db.q("SELECT p.user_id FROM professional_profiles p JOIN users us ON us.id=p.user_id ORDER BY p.rowid").map(r => db.prof(r.user_id));
  const profsVisiveis = () => admin ? todosProfs() : [eu];
  // profissional alvo de uma ação: o admin escolhe, o profissional é sempre ele mesmo
  const alvo = id => {
    if (!admin) return eu;
    const p = db.prof(id); if (!p) falha("dados_invalidos", 400, "Escolha o profissional."); return p;
  };
  const consulta = id => {
    const a = isId(id) ? db.um("SELECT * FROM appointments WHERE id=?", id) : null;
    if (!a || (!admin && a.professional_id !== u.id)) { db.audit(u, "agenda_alheia_negada", { tipo: "appointment", id: a ? a.id : null, resultado: "negado" }); falha(a ? "proibido" : "nao_encontrado", a ? 403 : 404); }
    return a;
  };
  const pub = a => {
    const p = db.prof(a.professional_id), tel = a.patient_id ? db.um("SELECT phone FROM patient_profiles WHERE user_id=?", a.patient_id)?.phone : a.guest_phone;
    const fim = fromMin(toMin(a.time) + a.duration_min);
    return { id: a.id, data: a.date, hora: a.time, fim, duracao: a.duration_min, servico: a.service, servicoNome: nomeServico(db, a.service), status: a.status,
      situacao: SITUACOES[a.status], canal: a.source, canalNome: CANAIS[a.source] || a.source, paciente: a.patient_id ? db.nomePaciente(a.patient_id) : (a.guest_name || "Paciente"),
      paciente_id: a.patient_id, convidado: !a.patient_id, telefone: tel || "", email: a.patient_id ? "" : (a.guest_email || ""), profissional_id: a.professional_id, profissional: p?.nome || "",
      especialidade: p?.especialidade || "", disciplina: DISC[p?.disciplina] || "", notas: a.notes || "", versao: a.version, motivoCancelamento: a.cancel_reason || "",
      remarcadaDe: a.rescheduled_from || "", pacienteFoto: a.patient_id ? db.temFoto(a.patient_id) : null,
      atendimento: admin ? null : db.um("SELECT id, status FROM encounters WHERE appointment_id=?", a.id), preConsultaFeita: preConsultaFeita(db, a.id), tele: telePub(db, a) };
  };
  const profPub = p => ({ id: p.id, nome: p.nome, especialidade: p.especialidade, disciplina: DISC[p.disciplina] || "", foto: p.foto, status: p.status,
    servicos: p.servicos.filter(s => db.um("SELECT active FROM services WHERE id=?", s)?.active).map(s => ({ id: s, nome: nomeServico(db, s), min: duracao(db, s), intervalo: intervalo(db, s) })) });
  const escopo = (pid) => admin ? (pid ? [pid] : profsVisiveis().map(p => p.id)) : [u.id];

  // ---------------------------------------------------------------- leitura
  if (rota === "/agenda/dados" && met === "GET") {
    const de = url.searchParams.get("de"), ate = url.searchParams.get("ate"), pf = url.searchParams.get("profissional") || "", dia = url.searchParams.get("dia") || de;
    if (!dataOk(de) || !dataOk(ate) || ate < de || Date.parse(ate) - Date.parse(de) > 62 * 864e5 || !dataOk(dia)) falha("dados_invalidos");
    if (pf && !isId(pf)) falha("dados_invalidos");
    const ids = escopo(pf), marcas = ids.map(() => "?").join(",") || "''";
    const consultas = db.q(`SELECT * FROM appointments WHERE date BETWEEN ? AND ? AND professional_id IN (${marcas}) ORDER BY date, time`, de, ate, ...ids).map(pub);
    const bloqueios = db.q(`SELECT * FROM schedule_blocks WHERE date BETWEEN ? AND ? AND removed_at IS NULL AND (professional_id IS NULL OR professional_id IN (${marcas})) ORDER BY date, start_time`, de, ate, ...ids)
      .map(x => ({ id: x.id, data: x.date, inicio: x.start_time, fim: x.end_time, motivo: x.reason || "", profissional_id: x.professional_id, clinica: !x.professional_id, podeRemover: admin || x.professional_id === u.id }));
    // compromissos da Google Agenda do profissional (só início e fim, sem título)
    const externos = db.q(`SELECT professional_id, date, start_time, end_time FROM external_busy WHERE date BETWEEN ? AND ? AND professional_id IN (${marcas}) ORDER BY date, start_time`, de, ate, ...ids)
      .map(x => ({ profissional_id: x.professional_id, data: x.date, inicio: x.start_time, fim: x.end_time }));
    const disponibilidade = Object.fromEntries(ids.map(id => [id, Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(w => [w, db.q("SELECT start_time i, end_time f FROM availability WHERE professional_id=? AND weekday=? ORDER BY start_time", id, w).map(r => [r.i, r.f])]))]));
    // indicadores do dia escolhido
    const doDia = db.q(`SELECT status FROM appointments WHERE date=? AND professional_id IN (${marcas})`, dia, ...ids);
    const conta = l => doDia.filter(x => l.includes(x.status)).length;
    let disponiveis = 0;
    for (const id of ids) { const p = db.prof(id); if (!p || p.status === "suspended") continue; const s = p.servicos.find(x => db.um("SELECT active FROM services WHERE id=?", x)?.active); if (s) disponiveis += livres(db, id, s, dia).length; }
    return {
      hoje: hojeBR(), dia, podeEditar, admin,
      profissionais: (admin ? profsVisiveis() : [eu]).map(profPub),
      consultas, bloqueios, externos, disponibilidade, regras: { passoMin: regras(db).passoMin },
      indicadores: { consultas: doDia.filter(x => x.status !== "cancelada").length, confirmadas: conta(["confirmada", "chegou", "em_atendimento", "realizada"]),
        aguardando: conta(["agendada", "aguardando_confirmacao", "reagendamento_solicitado"]), canceladas: conta(["cancelada"]), faltas: conta(["falta"]), disponiveis },
      situacoes: SITUACOES, canais: CANAIS, transicoes: TRANSICOES
    };
  }
  const mDet = rota.match(/^\/agenda\/consultas\/([^/]+)$/);
  if (mDet && met === "GET") {
    const a = consulta(mDet[1]);
    db.audit(u, "consulta_visualizada", { tipo: "appointment", id: a.id, paciente: a.patient_id });
    // conteúdo da pré-consulta: só o profissional da consulta (a recepção vê apenas se foi preenchida)
    const pre = admin ? null : preConsultaPub(db, a.id);
    if (pre) db.audit(u, "pre_consulta_visualizada", { tipo: "appointment", id: a.id, paciente: a.patient_id });
    const nomeAtor = (id, role) => !id ? (role === "visitante" ? "Visitante do site" : "Sistema") : role === "professional" ? db.prof(id)?.nome : role === "patient" ? "Paciente" : role === "admin" ? "Recepção" : "Sistema";
    return { consulta: pub(a), preConsulta: pre,
      historico: db.q("SELECT * FROM appointment_history WHERE appointment_id=? ORDER BY id DESC LIMIT 60", a.id).map(h => ({ em: h.at, acao: h.action, quem: nomeAtor(h.actor_id, h.actor_role), detalhe: h.detail ? JSON.parse(h.detail) : {} })),
      tarefas: db.q("SELECT id, kind, status, run_at, attempts, last_error, result FROM jobs WHERE ref_id=? ORDER BY run_at DESC LIMIT 30", a.id)
        .map(j => ({ id: j.id, tipo: j.kind, nome: rotuloTarefa(j.kind), status: j.status, quando: new Date(j.run_at).toISOString(), tentativas: j.attempts, erro: j.last_error || "", resultado: j.result ? JSON.parse(j.result) : null })),
      links: { google: linkGoogle(db, a), convite: await linkConvite(db, origem, a.id) },
      transicoes: TRANSICOES[a.status] || [] };
  }
  if (rota === "/agenda/livres" && met === "GET") {
    const p = alvo(url.searchParams.get("profissional")), s = url.searchParams.get("servico"), data = url.searchParams.get("data");
    if (!dataOk(data) || !p.servicos.includes(s)) falha("dados_invalidos");
    const ignorar = url.searchParams.get("ignorar") || "";
    let horarios = livres(db, p.id, s, data);
    if (isId(ignorar)) { // ao remarcar, o horário da própria consulta não conta como ocupado
      const r = regras(db), dur = duracao(db, s); horarios = [];
      for (const [i, f] of janelas(db, p.id, data)) for (let m = toMin(i); m + dur <= toMin(f); m += r.passoMin)
        if (instante(data, fromMin(m)).getTime() >= Date.now() - 15 * 60e3 && !conflito(db, p.id, data, fromMin(m), dur, s, ignorar)) horarios.push(fromMin(m));
    }
    return { horarios, duracao: duracao(db, s) };
  }
  if (rota === "/agenda/busca" && met === "GET") {
    const q = semAcento(txt(url.searchParams.get("q"), 80)); if (q.length < 2) return { resultados: [] };
    const ids = escopo(""), marcas = ids.map(() => "?").join(",");
    const rows = db.q(`SELECT a.* FROM appointments a LEFT JOIN patient_profiles pp ON pp.user_id=a.patient_id WHERE a.date BETWEEN ? AND ? AND a.professional_id IN (${marcas}) ORDER BY a.date DESC, a.time DESC LIMIT 3000`, hojeBR(-365), hojeBR(365), ...ids)
      .filter(a => semAcento(a.patient_id ? db.nomePaciente(a.patient_id) : a.guest_name || "").includes(q)).slice(0, 40);
    return { resultados: rows.map(pub) };
  }

  // ---------------------------------------------------------------- criar, remarcar, situação
  if (rota === "/agenda/consultas" && met === "POST") {
    exigeEdicao();
    const p = alvo(b.profissional_id), data = txt(b.data, 10), hora = txt(b.hora, 5), s = String(b.servico || "");
    if (!dataOk(data) || !horaOk(hora)) falha("dados_invalidos", 400, "Informe data e horário.");
    if (data < hojeBR(-1)) falha("dados_invalidos", 400, "Não é possível marcar consulta em data passada.");
    let pacienteId = null, nome = "", tel = "", email = "";
    if (b.paciente_id) {
      if (!isId(b.paciente_id) || !db.um("SELECT 1 FROM patient_profiles WHERE user_id=?", b.paciente_id)) falha("dados_invalidos", 400, "Paciente não encontrado.");
      if (!admin) db.acessoPaciente(u, b.paciente_id);
      pacienteId = b.paciente_id;
    } else {
      nome = txt(b.nome, 100); tel = txt(b.telefone, 30).replace(/\D/g, ""); email = txt(b.email, 200).toLowerCase();
      if (nome.length < 3 || !/^\d{10,13}$/.test(tel)) falha("dados_invalidos", 400, "Informe o paciente (nome e telefone com DDD).");
      if (email && !/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)) falha("dados_invalidos", 400, "E-mail inválido.");
    }
    const chave = typeof b.chave === "string" && /^[0-9a-f-]{36}$/.test(b.chave) ? b.chave : null;
    const r = criarConsulta(db, u, { profId: p.id, pacienteId, nome, telefone: tel, email, data, hora, servico: s, notas: txt(b.notas, 300) || null,
      canal: admin ? "admin" : "profissional", chave, foraDoHorario: b.foraDoHorario === true, status: b.confirmada === false ? "agendada" : "confirmada", waConsent: b.whatsapp === true });
    // autorização dada na recepção vale para as próximas consultas (o paciente pode desligar no portal ou com SAIR)
    if (!r.repetido && pacienteId && b.whatsapp === true) db.run("INSERT OR IGNORE INTO comm_prefs(user_id,whatsapp,source,updated_at) VALUES(?,1,'recepcao',?)", pacienteId, new Date().toISOString());
    if (!r.repetido) {
      if (pacienteId) db.notificar(pacienteId, "Consulta marcada", `${nomeServico(db, s)} com ${p.nome} em ${data.split("-").reverse().join("/")} às ${hora}`, "consultas");
      if (admin) db.notificar(p.id, "Nova consulta na sua agenda", `${data.split("-").reverse().join("/")} às ${hora}`, "agenda");
      db.audit(u, "consulta_criada", { tipo: "appointment", id: r.id, paciente: pacienteId });
    }
    return r;
  }
  if (mDet && met === "PUT") {
    exigeEdicao();
    const a = consulta(mDet[1]), data = txt(b.data, 10), hora = txt(b.hora, 5);
    if (!dataOk(data) || !horaOk(hora)) falha("dados_invalidos", 400, "Informe data e horário.");
    if (instante(data, hora).getTime() < Date.now() - 15 * 60e3) falha("dados_invalidos", 400, "Escolha um horário futuro.");
    const profId = admin && b.profissional_id ? alvo(b.profissional_id).id : a.professional_id;
    const r = remarcar(db, u, a, { data, hora, servico: b.servico || a.service, profId, versao: b.versao, foraDoHorario: b.foraDoHorario === true, confirmada: b.confirmada === true, motivo: txt(b.motivo, 200), manterDuracao: true });
    if (b.notas !== undefined) db.run("UPDATE appointments SET notes=? WHERE id=?", txt(b.notas, 300) || null, a.id);
    db.audit(u, "consulta_remarcada", { tipo: "appointment", id: a.id, paciente: a.patient_id });
    return r;
  }
  const mSit = rota.match(/^\/agenda\/consultas\/([^/]+)\/situacao$/);
  if (mSit && met === "POST") {
    const a = consulta(mSit[1]);
    if (b.status === "cancelada" || b.status === "reagendamento_solicitado") exigeEdicao();
    const r = mudarSituacao(db, u, a, String(b.status || ""), { motivo: txt(b.motivo, 200), versao: b.versao });
    const aviso = { confirmada: "Consulta confirmada", cancelada: "Consulta cancelada pela clínica", reagendamento_solicitado: "A clínica vai remarcar sua consulta", falta: null }[b.status];
    if (aviso && a.patient_id) db.notificar(a.patient_id, aviso, `${a.date.split("-").reverse().join("/")} às ${a.time}`, "consultas");
    if (admin && ["cancelada", "confirmada"].includes(b.status)) db.notificar(a.professional_id, "Agenda alterada pela recepção", `${a.date.split("-").reverse().join("/")} às ${a.time}: ${SITUACOES[b.status]}`, "agenda");
    db.audit(u, "consulta_status_" + b.status, { tipo: "appointment", id: a.id, paciente: a.patient_id });
    return r;
  }
  const mIcs = rota.match(/^\/agenda\/consultas\/([^/]+)\/ics$/);
  if (mIcs && met === "GET") { const a = consulta(mIcs[1]); return new Response(icsConsulta(db, a), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": "attachment; filename=consulta.ics", "cache-control": "no-store" } }); }

  // ---------------------------------------------------------------- bloqueios
  if (rota === "/agenda/bloqueios" && met === "POST") {
    exigeEdicao();
    const data = txt(b.data, 10), ini = txt(b.inicio, 5), fim = txt(b.fim, 5), motivo = txt(b.motivo, 120);
    if (!dataOk(data) || !horaOk(ini) || !horaOk(fim) || toMin(fim) <= toMin(ini)) falha("dados_invalidos", 400, "Informe a data e o intervalo (início antes do fim).");
    const ate = b.repetirAte ? txt(b.repetirAte, 10) : data;
    if (!dataOk(ate) || ate < data || Date.parse(ate) - Date.parse(data) > 120 * 864e5) falha("dados_invalidos", 400, "Repetição de até 120 dias.");
    const clinica = admin && b.clinica === true;
    const pid = clinica ? null : alvo(b.profissional_id).id;
    const dias = []; for (let d = data; d <= ate; d = somaDias(d, b.semanal ? 7 : 1)) dias.push(d);
    // não cria bloqueio por cima de consulta a realizar (a consulta ficaria sem aviso ao paciente)
    for (const d of dias) {
      const ocupada = db.q(`SELECT time, duration_min FROM appointments WHERE date=? AND status IN (${ABERTAS.map(() => "?").join(",")}) ${pid ? "AND professional_id=?" : ""}`, d, ...ABERTAS, ...(pid ? [pid] : []))
        .find(a => toMin(a.time) < toMin(fim) && toMin(a.time) + a.duration_min > toMin(ini));
      if (ocupada) falha("conflito", 409, `Há consulta às ${ocupada.time} em ${d.split("-").reverse().join("/")}. Remarque ou cancele antes de bloquear.`);
    }
    const ids = [];
    for (const d of dias) { const id = crypto.randomUUID(); ids.push(id); db.run("INSERT INTO schedule_blocks VALUES(?,?,?,?,?,?,?,?,NULL)", id, pid, d, ini, fim, motivo || null, u.id, new Date().toISOString()); }
    db.audit(u, "horario_bloqueado", { tipo: "schedule_block", id: ids[0] });
    return { ok: true, criados: ids.length };
  }
  const mBl = rota.match(/^\/agenda\/bloqueios\/([^/]+)\/remover$/);
  if (mBl && met === "POST") {
    exigeEdicao();
    const x = isId(mBl[1]) ? db.um("SELECT * FROM schedule_blocks WHERE id=? AND removed_at IS NULL", mBl[1]) : null;
    if (!x) falha("nao_encontrado", 404);
    if (!admin && x.professional_id !== u.id) falha("proibido", 403);
    db.run("UPDATE schedule_blocks SET removed_at=? WHERE id=?", new Date().toISOString(), x.id);
    db.audit(u, "bloqueio_removido", { tipo: "schedule_block", id: x.id });
    return { ok: true };
  }

  // ---------------------------------------------------------------- configuração (serviços, regras, horário de atendimento)
  if (rota === "/agenda/config" && met === "GET") {
    const ids = escopo("");
    return { admin, podeEditar, regras: regras(db),
      servicos: db.q("SELECT * FROM services ORDER BY rowid").map(s => ({ id: s.id, nome: s.name, duracao: s.duration_min, intervalo: s.buffer_min, ativo: Boolean(s.active) })),
      profissionais: ids.map(id => { const p = db.prof(id); return { id, nome: p.nome, especialidade: p.especialidade, semana: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(w => [w, janelas(db, id, `2024-01-${String(7 + w).padStart(2, "0")}`)])) }; }) };
  }
  const mServ = rota.match(/^\/agenda\/servicos\/([a-z_]+)$/);
  if (mServ && met === "PUT") {
    if (!admin) falha("proibido", 403);
    const s = db.um("SELECT * FROM services WHERE id=?", mServ[1]); if (!s) falha("nao_encontrado", 404);
    const dur = Number(b.duracao), buf = Number(b.intervalo ?? 0);
    if (!Number.isInteger(dur) || dur < 5 || dur > 480 || !Number.isInteger(buf) || buf < 0 || buf > 120) falha("dados_invalidos", 400, "Duração de 5 a 480 minutos e intervalo de 0 a 120.");
    db.run("UPDATE services SET duration_min=?, buffer_min=?, active=?, updated_at=? WHERE id=?", dur, buf, b.ativo === false ? 0 : 1, new Date().toISOString(), s.id);
    db.audit(u, "servico_configurado", { tipo: "service", id: s.id });
    return { ok: true };
  }
  if (rota === "/agenda/regras" && met === "PUT") {
    if (!admin) falha("proibido", 403);
    const n = (v, a, z) => { const x = Number(v); if (!Number.isInteger(x) || x < a || x > z) falha("dados_invalidos", 400, "Valor fora do permitido."); return x; };
    const r = { antecedenciaMinHoras: n(b.antecedenciaMinHoras, 0, 168), diasAFrente: n(b.diasAFrente, 1, 365), passoMin: n(b.passoMin, 5, 120),
      lembrete24h: b.lembrete24h !== false, lembreteDia: b.lembreteDia !== false, lembreteDiaHora: horaOk(b.lembreteDiaHora) ? b.lembreteDiaHora : "07:30",
      posConsulta: b.posConsulta === true, posConsultaHoras: n(b.posConsultaHoras ?? 2, 0, 72) };
    db.run("INSERT OR REPLACE INTO settings VALUES('agenda_regras', ?)", JSON.stringify(r));
    db.audit(u, "regras_agenda_alteradas");
    return { ok: true, regras: r };
  }
  const mDisp = rota.match(/^\/agenda\/disponibilidade\/([^/]+)$/);
  if (mDisp && met === "PUT") {
    exigeEdicao();
    const p = admin ? alvo(mDisp[1]) : (mDisp[1] === u.id ? eu : falha("proibido", 403));
    const semana = b.semana && typeof b.semana === "object" ? b.semana : falha("dados_invalidos");
    const linhas = [];
    for (const [w, lista] of Object.entries(semana)) {
      const dia = Number(w); if (!Number.isInteger(dia) || dia < 0 || dia > 6 || !Array.isArray(lista) || lista.length > 6) falha("dados_invalidos");
      const ord = lista.map(x => [txt(x?.[0], 5), txt(x?.[1], 5)]).sort((x, y) => x[0].localeCompare(y[0]));
      ord.forEach(([i, f], k) => {
        if (!horaOk(i) || !horaOk(f) || toMin(f) <= toMin(i)) falha("dados_invalidos", 400, "Cada período precisa de início antes do fim.");
        if (k && toMin(i) < toMin(ord[k - 1][1])) falha("dados_invalidos", 400, "Há períodos sobrepostos no mesmo dia.");
        linhas.push([dia, i, f]);
      });
    }
    db.run("DELETE FROM availability WHERE professional_id=?", p.id);
    for (const [dia, i, f] of linhas) db.run("INSERT INTO availability VALUES(?,?,?,?)", p.id, dia, i, f);
    db.audit(u, "disponibilidade_alterada", { tipo: "availability", id: p.id });
    return { ok: true };
  }

  // ---------------------------------------------------------------- fila de tarefas (monitoramento)
  if (rota === "/agenda/tarefas" && met === "GET") {
    if (!admin) falha("proibido", 403);
    const st = url.searchParams.get("status") || "";
    const rows = db.q("SELECT * FROM jobs WHERE (?='' OR status=?) ORDER BY updated_at DESC LIMIT 200", st, st);
    const cont = Object.fromEntries(db.q("SELECT status, COUNT(*) n FROM jobs GROUP BY status").map(r => [r.status, r.n]));
    return { contagem: cont, tarefas: rows.map(j => { const a = db.um("SELECT date, time, patient_id, guest_name FROM appointments WHERE id=?", j.ref_id);
      return { id: j.id, tipo: j.kind, nome: rotuloTarefa(j.kind), status: j.status, quando: new Date(j.run_at).toISOString(), tentativas: j.attempts, erro: j.last_error || "", resultado: j.result ? JSON.parse(j.result) : null,
        consulta: a ? { data: a.date, hora: a.time, paciente: a.patient_id ? db.nomePaciente(a.patient_id) : a.guest_name } : null }; }) };
  }
  const mRep = rota.match(/^\/agenda\/tarefas\/([^/]+)\/reprocessar$/);
  if (mRep && met === "POST") { if (!admin) falha("proibido", 403); const r = reprocessar(db, mRep[1]); db.audit(u, "tarefa_reprocessada", { tipo: "job", id: mRep[1] }); return r; }

  falha("nao_encontrado", 404);
}
