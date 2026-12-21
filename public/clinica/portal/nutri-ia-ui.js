// CORPUS CONNECT · IA de apoio ao profissional: rascunho de plano, resumo de consulta e materiais
// A resposta da IA nunca é salva sozinha: aparece para revisão e só entra na tela quando o profissional usa.
import { api, h, ic, numBR, dataBR, toast, msg, enviando, modal, confirmar, campo, card } from "/clinica/portal/nucleo.js";

const semLigar = () => modal("A IA ainda não está ligada", "Esta função depende de uma configuração da clínica.", h("div", {},
  h("p", { class: "rot mb" }, "A administração liga em Mensagens e integrações, depois de cadastrar a chave da Anthropic e confirmar a base legal (LGPD). Até lá, os modelos prontos e o preenchimento manual continuam funcionando.")));
let ATIVA = null;
export async function iaAtiva() { ATIVA ??= api("/prof/ia").then(r => r.ativa).catch(() => { ATIVA = null; return false; }); return ATIVA; }
const aoClicar = fn => async ev => { const bt = ev.currentTarget; let ok; await enviando(bt, async () => { ok = await iaAtiva(); }); if (!ok) { ATIVA = null; return semLigar(); } fn(); };
const botao = (rotulo, fn) => h("button", { type: "button", class: "bt bt-sec", onclick: aoClicar(fn) }, ic("ia"), rotulo);
const alertasUl = (l, titulo) => l.length ? h("div", { class: "nx-conf" }, h("b", {}, titulo), h("ul", { class: "nx-alertas" }, l.map(t => h("li", {}, ic("alerta"), h("div", {}, h("span", {}, t)))))) : null;
const espera = texto => h("div", { class: "nx-espera", role: "status" }, h("div", { class: "giro" }), h("p", {}, texto));
const ENVIO = "Vão para a IA: idade, sexo, peso, altura, objetivo, alergias, condições, medicamentos e exames alterados. Nome, telefone e documentos não são enviados.";

// ---------------------------------------------------------------- plano alimentar
const REFS = [["cafe", "Café da manhã"], ["lanche_manha", "Lanche da manhã"], ["almoco", "Almoço"], ["lanche_tarde", "Lanche da tarde"], ["jantar", "Jantar"], ["ceia", "Ceia"]];
const MET = [["kcal", "Energia (kcal)"], ["cho", "Carboidratos (g)"], ["ptn", "Proteínas (g)"], ["lip", "Gorduras (g)"], ["fib", "Fibras (g)"]];

// alimentos: função que devolve a base completa; aplicar: recebe o conteúdo do plano para o editor
export function botaoPlanoIA({ pid, lerPlano, alimentos, aplicar }) {
  return botao("Rascunho com IA", () => {
    const atual = lerPlano(), aviso = h("div"), corpo = h("div");
    const ins = Object.fromEntries(MET.map(([k]) => [k, h("input", { inputmode: "numeric", valor: atual.meta?.[k] ? String(Math.round(atual.meta[k])) : "" })]));
    const usadas = new Set((atual.refeicoes || []).map(r => r.tipo));
    const refs = REFS.map(([k, r]) => [k, h("input", { type: "checkbox", checked: usadas.size ? usadas.has(k) : k !== "ceia" }), r]);
    const pref = h("textarea", { rows: 3, maxlength: 1500, placeholder: "Ex.: não gosta de peixe, treina às 18h, almoça no trabalho, prefere preparo rápido." }); pref.value = atual.rotina || "";
    const f = h("form", {}, aviso, h("div", { class: "g3" }, MET.map(([k, r]) => campo(r, ins[k]))),
      h("div", { class: "campo" }, h("span", {}, "Refeições"), h("div", { class: "nx-checks" }, refs.map(([, i, r]) => h("label", { class: "check" }, i, h("span", {}, r))))),
      campo("Preferências e rotina", pref), h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, ENVIO)),
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("ia"), "Montar rascunho")));
    corpo.append(f);
    const m = modal("Rascunho de plano com IA", "A IA sugere, você revisa. Os nutrientes são calculados pela tabela de alimentos do sistema.", corpo, { largo: true });
    f.addEventListener("submit", async e => {
      e.preventDefault(); msg(aviso, "");
      const dados = { paciente_id: pid, meta: Object.fromEntries(MET.map(([k]) => [k, ins[k].value])), refeicoes: refs.filter(([, i]) => i.checked).map(([k]) => k), preferencias: pref.value };
      if (!Number(dados.meta.kcal)) return msg(aviso, "Informe a meta de energia (kcal).");
      if (!dados.refeicoes.length) return msg(aviso, "Escolha pelo menos uma refeição.");
      corpo.replaceChildren(espera("Montando o rascunho. Pode levar cerca de um minuto."));
      try { revisar(await api("/prof/ia/plano", { metodo: "POST", dados })); }
      catch (err) { corpo.replaceChildren(f); msg(aviso, err.message); }
    });
    function revisar(r) {
      corpo.replaceChildren(alertasUl(r.alertas, "Confira antes de usar"),
        h("div", { class: "nv-kpis mb" }, MET.map(([k, rot]) => h("div", { class: "nv-kpi" }, h("small", {}, rot), h("b", {}, numBR(r.total[k])), h("span", {}, r.meta[k] ? `meta ${numBR(r.meta[k])}` : "sem meta")))),
        h("p", { class: "nx-just" }, h("b", {}, "Por que estas escolhas: "), r.justificativa),
        r.refeicoes.map(x => h("section", { class: "nx-ref" }, h("h4", {}, x.nome, x.hora ? h("small", {}, " · " + x.hora) : null), h("ul", {}, x.itens.map(i => h("li", {}, h("span", {}, i.nome), h("small", {}, [i.med, `${numBR(i.g)} g`].filter(Boolean).join(" · "))))), x.texto ? h("p", { class: "rot" }, x.texto) : null)),
        r.orientacoes ? h("p", { class: "nx-just" }, h("b", {}, "Orientações: "), r.orientacoes) : null,
        h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => corpo.replaceChildren(f) }, "Pedir de outro jeito"),
          h("button", { type: "button", class: "bt bt-pri", onclick: async ev => {
            const bt = ev.currentTarget;
            if ((atual.refeicoes || []).some(x => x.itens?.length || x.texto) && !await confirmar("Substituir as refeições?", "As refeições que estão na tela dão lugar ao rascunho. O plano salvo só muda quando você salvar.", "Substituir")) return;
            await enviando(bt, async () => {
              const porId = new Map((await alimentos()).map(a => [a.id, a]));
              const refeicoes = r.refeicoes.map(x => ({ tipo: x.tipo, nome: x.nome, hora: x.hora, texto: x.texto, subs: "", itens: x.itens.flatMap(i => { const a = porId.get(i.id); return a ? [{ aid: a.id, nome: a.n, fonte: a.fonte, g: i.g, med: i.med, b: { kcal: a.kcal, cho: a.cho, ptn: a.ptn, lip: a.lip, fib: a.fib } }] : []; }) }));
              const { semana, ...resto } = atual;
              aplicar({ ...resto, modo: "calculado", meta: { ...atual.meta, ...r.meta }, refeicoes, orientacoes: atual.orientacoes || r.orientacoes, rotina: pref.value || atual.rotina,
                obs: [atual.obs, `Rascunho montado com IA em ${new Date().toLocaleDateString("pt-BR")}. ${r.justificativa}`].filter(Boolean).join("\n\n").slice(0, 2000) });
            });
            m.fechar(); toast("Rascunho na tela. Revise, ajuste e salve.");
          } }, ic("ok"), "Usar como rascunho")));
      m.el.scrollTop = 0; corpo.closest(".modal-c")?.scrollTo?.({ top: 0 });
    }
  });
}

// ---------------------------------------------------------------- materiais
const MAT = { receitas: ["Receitas", "Ex.: lanches da tarde rápidos com proteína, sem leite."], compras: ["Lista de compras", "Ex.: prioridade para feira e itens que duram a semana."], orientacao: ["Orientação", "Ex.: como montar o prato fora de casa."] };
export function botaoMaterialIA({ pid, aplicar, temTexto }) {
  return botao("Escrever com IA", () => {
    const aviso = h("div"), corpo = h("div");
    const tipo = h("select", {}, Object.entries(MAT).map(([k, [r]]) => h("option", { value: k }, r)));
    const tema = h("textarea", { rows: 3, maxlength: 1000, placeholder: MAT.receitas[1] });
    const usar = h("input", { type: "checkbox" }), dias = h("input", { inputmode: "numeric", valor: "7" }), cDias = campo("Dias da lista", dias); cDias.hidden = true;
    tipo.addEventListener("change", () => { tema.placeholder = MAT[tipo.value][1]; cDias.hidden = tipo.value !== "compras"; if (pid && tipo.value === "compras") usar.checked = true; });
    const f = h("form", {}, aviso, campo("O que você quer", tipo), campo("Tema e detalhes", tema), cDias, pid ? h("label", { class: "check" }, usar, h("span", {}, "Usar o plano alimentar deste paciente")) : null,
      pid ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Alergias, condições e objetivo do paciente entram no pedido. Nome e contato não são enviados.")) : null,
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("ia"), "Escrever")));
    corpo.append(f);
    const m = modal("Material com IA", "O texto entra no campo para você revisar. Depois é só imprimir em PDF ou liberar ao paciente.", corpo, { largo: true });
    f.addEventListener("submit", async e => {
      e.preventDefault(); msg(aviso, "");
      if (!tema.value.trim() && !usar.checked) return msg(aviso, "Descreva o tema.");
      corpo.replaceChildren(espera("Escrevendo o material."));
      try {
        const r = await api("/prof/ia/material", { metodo: "POST", dados: { tipo: tipo.value, tema: tema.value, paciente_id: pid || undefined, usarPlano: usar.checked, dias: dias.value } });
        const previa = h("textarea", { rows: 16, maxlength: 6000, "aria-label": "Texto do material" }); previa.value = r.texto;
        corpo.replaceChildren(alertasUl(r.conferir, "Confira antes de usar"), campo(r.titulo || "Material", previa), h("div", { class: "modal-acoes" },
          h("button", { type: "button", class: "bt bt-lin", onclick: () => corpo.replaceChildren(f) }, "Pedir de outro jeito"),
          h("button", { type: "button", class: "bt bt-pri", onclick: async () => {
            if (temTexto() && !await confirmar("Substituir o texto?", "O texto que está no campo dá lugar a este material.", "Substituir")) return;
            aplicar({ texto: previa.value }, r.titulo); m.fechar(); toast("Material na tela. Revise e salve.");
          } }, ic("ok"), "Usar este texto")));
      } catch (err) { corpo.replaceChildren(f); msg(aviso, err.message); }
    });
  });
}

// ---------------------------------------------------------------- resumo de consulta
// ditado pelo reconhecimento de voz do navegador (quando existe); o áudio não passa pelo servidor da clínica
function ditado(alvo, estadoEl) {
  const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) return null;
  let rec = null, ligado = false;
  const bt = h("button", { type: "button", class: "bt bt-lin" });
  const pinta = () => { bt.replaceChildren(ic(ligado ? "pausa" : "play"), ligado ? "Parar ditado" : "Ditar"); bt.classList.toggle("nx-gravando", ligado); estadoEl.textContent = ligado ? "Ouvindo. Fale normalmente." : ""; };
  const parar = () => { ligado = false; try { rec?.stop(); } catch { /* já parado */ } pinta(); };
  bt.addEventListener("click", () => {
    if (ligado) return parar();
    rec = new R(); rec.lang = "pt-BR"; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => { let parcial = ""; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) { alvo.value = (alvo.value + (alvo.value && !/\s$/.test(alvo.value) ? " " : "") + t.trim() + " ").slice(0, 30000); alvo.scrollTop = alvo.scrollHeight; } else parcial += t; } if (ligado) estadoEl.textContent = parcial ? "… " + parcial : "Ouvindo. Fale normalmente."; };
    rec.onerror = e => { if (e.error === "no-speech") return; ligado = false; pinta(); estadoEl.textContent = e.error === "not-allowed" || e.error === "service-not-allowed" ? "O navegador bloqueou o microfone. Libere nas permissões do site ou escreva o relato." : "O ditado parou. Toque em Ditar para continuar ou escreva o relato."; };
    rec.onend = () => { if (!ligado) return; try { rec.start(); } catch { parar(); } }; // o navegador encerra sozinho após silêncio
    try { rec.start(); ligado = true; pinta(); } catch { estadoEl.textContent = "Não foi possível iniciar o ditado."; }
  });
  pinta();
  return { bt, parar };
}
// form: formulário do registro; resumo: texto ao paciente; aoAplicar: chamado depois de preencher
export function cardResumoIA({ atendimentoId, campos, form, resumo, aoAplicar }) {
  const abrir = () => {
    const aviso = h("div"), corpo = h("div"), est = h("small", { class: "rot", role: "status" });
    const t = h("textarea", { rows: 10, maxlength: 30000, placeholder: "Dite ou escreva como foi a consulta. Ex.: paciente veio para retorno, relata melhor adesão ao café da manhã, peso 72,4 kg…" });
    const ok = h("input", { type: "checkbox" }), D = ditado(t, est);
    const f = h("form", {}, aviso, campo("Relato da consulta", t), h("div", { class: "acoes-linha mb" }, D?.bt, est),
      D ? h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "O ditado usa o reconhecimento de voz do seu navegador, que pode enviar o áudio ao fabricante (Google ou Apple). O sistema da clínica não grava áudio.")) : h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Este navegador não tem ditado. No celular, use o microfone do teclado; no computador, use o Chrome ou o Safari.")),
      h("label", { class: "check" }, ok, h("span", {}, "O paciente foi avisado e concordou com o uso de ditado e IA para organizar o registro.")),
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, ic("ia"), "Organizar no prontuário")));
    corpo.append(f);
    const m = modal("Resumo da consulta", "A IA separa o relato nos campos do registro. Você confere antes de usar.", corpo, { largo: true, aoFechar: () => D?.parar() });
    f.addEventListener("submit", async e => {
      e.preventDefault(); msg(aviso, ""); D?.parar();
      if (t.value.trim().length < 40) return msg(aviso, "Conte um pouco mais sobre a consulta.");
      if (!ok.checked) return msg(aviso, "Confirme que o paciente foi avisado e concordou.");
      corpo.replaceChildren(espera("Organizando o relato."));
      try { revisar(await api("/prof/ia/consulta", { metodo: "POST", dados: { atendimento_id: atendimentoId, texto: t.value, autorizado: true } })); }
      catch (err) { corpo.replaceChildren(f); msg(aviso, err.message); }
    });
    function revisar(r) {
      const linhas = campos.filter(c => r.campos[c.id] != null).map(c => ({ c, usar: h("input", { type: "checkbox", checked: true }), v: r.campos[c.id], antes: form.elements[c.id]?.value.trim() }));
      const usarOri = h("input", { type: "checkbox", checked: Boolean(r.orientacoes) });
      const linha = (usar, rot, v, antes) => h("label", { class: "nx-campo" }, usar, h("div", {}, h("b", {}, rot), h("p", {}, v), antes ? h("small", {}, "Já existe texto neste campo: o novo entra embaixo (ou no lugar, se for número ou data).") : null));
      corpo.replaceChildren(alertasUl(r.conferir, "Trechos para conferir"), linhas.length || r.orientacoes ? null : h("p", { class: "msg msg-aviso" }, ic("alerta"), h("span", {}, "Nada do relato coube nos campos. Tente contar com mais detalhes.")),
        linhas.map(l => linha(l.usar, l.c.rotulo, l.c.tipo === "data" ? dataBR(l.v) : l.c.tipo === "numero" ? numBR(l.v) : l.v, l.antes)),
        r.orientacoes ? linha(usarOri, "Orientações ao paciente", r.orientacoes, resumo.value.trim()) : null,
        h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => corpo.replaceChildren(f) }, "Voltar ao relato"),
          h("button", { type: "button", class: "bt bt-pri", onclick: () => {
            const juntar = (el, v) => { el.value = (el.value.trim() ? el.value.trim() + "\n\n" + v : v).slice(0, el.maxLength > 0 ? el.maxLength : 8000); };
            for (const l of linhas) if (l.usar.checked) { const el = form.elements[l.c.id]; if (l.c.tipo === "numero") el.value = String(l.v).replace(".", ","); else if (l.c.tipo === "area") juntar(el, l.v); else if (l.c.tipo === "texto") el.value = (el.value.trim() ? el.value.trim() + "; " : "").concat(l.v).slice(0, 300); else el.value = l.v; }
            if (r.orientacoes && usarOri.checked) juntar(resumo, r.orientacoes);
            form.dispatchEvent(new Event("input", { bubbles: true })); m.fechar(); aoAplicar?.(); toast("Campos preenchidos. Revise cada etapa antes de finalizar.");
          } }, ic("ok"), "Preencher o registro")));
    }
  };
  return card("Resumo por voz ou texto", "ia", h("div", {}, h("p", { class: "rot mb" }, "Conte a consulta em voz alta ou por escrito e receba os campos do prontuário e o retorno organizados."), h("button", { type: "button", class: "bt bt-sec bt-bloco", onclick: aoClicar(abrir) }, ic("ia"), "Resumir consulta")));
}
