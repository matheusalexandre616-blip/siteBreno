// CORPUS INTELLIGENCE · Tela de instrumentos de acompanhamento (aba da ficha do paciente)
// Nutrição: instrumentos da área de cada nutricionista + notas de alinhamento autorizadas.
// Psicanálise: acompanhamento confidencial (só a analista) + nota de alinhamento opcional.
import { api, h, ic, dataBR, dataHoraBR, hoje, numBR, toast, msg, enviando, modal, confirmar, vazio, grafico, card, kpi } from "/clinica/portal/nucleo.js";
import { INSTRUMENTOS, calculos, SERIES } from "/clinica/portal/instrumentos.js";

const rotOp = (c, v) => c.opcoes.find(([k]) => k === v)?.[1] || v;
const campos = def => def.secoes.flatMap(s => s.campos);

export async function abaInstrumentos(area, paciente, { aberto } = {}) {
  const d = await api("/prof/instrumentos/" + encodeURIComponent(paciente.id));
  const psi = d.disciplina === "psicanalise";
  const recarregar = tipo => abaInstrumentos(area, paciente, { aberto: tipo });
  const porTipo = tipo => d.registros.filter(r => r.tipo === tipo);

  const blocos = [];
  if (psi) blocos.push(painelSessoes(d.sessoes), painelAlinhamentoPsi(d.alinhamentos, paciente, () => recarregar(aberto)));
  else if (d.alinhamentos.length) blocos.push(painelAlinhamentoNutri(d.alinhamentos));

  const detalhe = h("div", { class: "ins-det" });
  const cartao = tipo => {
    const def = INSTRUMENTOS[tipo], n = porTipo(tipo).length;
    return h("button", { class: "ins-card", dados: { tipo }, "aria-pressed": "false", onclick: () => abrir(tipo) },
      h("span", { class: "ins-ic" }, ic(def.icone || "clipboard")), h("b", {}, def.nome), h("small", {}, def.curto), h("i", {}, n ? `${n} registro(s)` : "Sem registros"));
  };
  const grade = h("div", { class: "ins-grade" }, d.instrumentos.meus.map(cartao));
  const outros = d.instrumentos.outros.length ? h("details", { class: "ins-outros" }, h("summary", {}, `Outros instrumentos da ${psi ? "psicanálise" : "nutrição"} (${d.instrumentos.outros.length})`),
    h("div", { class: "ins-grade" }, d.instrumentos.outros.map(cartao))) : null;

  function abrir(tipo) {
    grade.parentNode && area.querySelectorAll(".ins-card").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tipo === tipo)));
    const def = INSTRUMENTOS[tipo], regs = porTipo(tipo);
    const series = (SERIES[tipo] || []).map(id => campos(def).find(c => c.id === id)).filter(Boolean)
      .filter(c => regs.filter(r => r.dados[c.id] != null).length >= 2);
    const graf = h("div");
    const desenhar = c => graf.replaceChildren(grafico([...regs].reverse().map(r => ({ data: r.data, [c.id]: r.dados[c.id] })), c.id, c.un || ""));
    const seg = series.length ? h("div", { class: "seg mb", role: "group" }, series.map((c, i) => h("button", { "aria-pressed": String(i === 0), onclick: ev => {
      seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", "false")); ev.currentTarget.setAttribute("aria-pressed", "true"); desenhar(c);
    } }, c.rotulo))) : null;
    if (series.length) desenhar(series[0]);
    detalhe.replaceChildren(
      h("div", { class: "ins-cab" }, h("div", {}, h("h3", {}, def.nome), h("p", {}, def.desc)),
        h("button", { class: "bt bt-pri", onclick: () => formulario(tipo, null) }, ic("editar"), "Novo registro")),
      def.confidencial ? h("p", { class: "msg msg-info" }, ic("cadeado"), h("span", {}, "Confidencial: só você vê estes registros. Nada daqui vai para a nutrição nem para a recepção.")) : null,
      seg, series.length ? graf : null,
      regs.length ? h("ul", { class: "ins-lista" }, regs.map(r => itemRegistro(def, r))) : vazio(def.icone || "clipboard", "Nenhum registro ainda", "Os registros deste instrumento ficam só com você e formam a evolução do paciente."));
    history.replaceState(null, "", `#pacientes/${paciente.id}/acomp`);
  }

  function itemRegistro(def, r) {
    const calc = calculos(r.tipo, r.dados);
    const destaques = campos(def).filter(c => r.dados[c.id] != null && c.tipo !== "area").slice(0, 6).map(c => h("span", { class: "ins-v" }, h("small", {}, c.rotulo), valorTexto(c, r.dados[c.id])));
    return h("li", { class: "card ins-reg" },
      h("div", { class: "ins-reg-cab" }, h("b", {}, dataBR(r.data)), h("small", {}, `Atualizado ${dataHoraBR(r.atualizadoEm)}`),
        h("div", { class: "acao" },
          h("button", { class: "bt bt-ghost bt-sm", onclick: () => ver(def, r) }, ic("olho"), "Ver"),
          h("button", { class: "bt bt-ghost bt-sm", onclick: () => formulario(r.tipo, r) }, ic("editar"), "Editar"))),
      destaques.length ? h("div", { class: "ins-vs" }, destaques) : null,
      calc.length ? h("div", { class: "ins-calc" }, calc.map(x => h("span", {}, h("small", {}, x.rotulo), x.valor))) : null);
  }

  function ver(def, r) {
    const calc = calculos(r.tipo, r.dados);
    const mv = modal(`${def.nome} · ${dataBR(r.data)}`, def.confidencial ? "Registro confidencial." : null, h("div", { class: "ins-ver" },
      def.secoes.map(s => {
        const cs = s.campos.filter(c => r.dados[c.id] != null && r.dados[c.id] !== "");
        return cs.length ? h("section", {}, h("h4", {}, s.titulo), h("dl", {}, cs.map(c => [h("dt", {}, c.rotulo), h("dd", { class: c.tipo === "area" ? "longo" : "" }, valorTexto(c, r.dados[c.id]))]))) : null;
      }),
      calc.length ? h("section", {}, h("h4", {}, "Cálculos de apoio"), h("dl", {}, calc.map(x => [h("dt", {}, x.rotulo), h("dd", {}, x.valor, x.nota ? h("small", {}, x.nota) : null)]))) : null,
      h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-perigo bt-sm", onclick: async e => {
        if (!await confirmar("Remover este registro?", "Ele sai da evolução do paciente. A remoção fica registrada na auditoria.", "Remover", true)) return;
        try { await api(`/prof/instrumentos/item/${r.id}/remover`, { metodo: "POST", dados: {} }); mv.fechar(); toast("Registro removido."); recarregar(r.tipo); } catch (er) { toast(er.message, true); }
      } }, ic("x"), "Remover"))), { largo: true });
  }

  function formulario(tipo, reg) {
    const def = INSTRUMENTOS[tipo], v = reg?.dados || {};
    const erro = h("div"), calcBox = h("div", { class: "ins-calc ins-calc-vivo" });
    const data = h("input", { type: "date", name: "data", value: reg?.data || hoje(), max: hoje(30), required: true });
    const entradas = {};
    const secoes = def.secoes.map(s => h("fieldset", { class: "ins-sec" }, h("legend", {}, s.titulo), h("div", { class: "ins-campos" }, s.campos.map(c => {
      let inp;
      if (c.tipo === "area") inp = h("textarea", { rows: 3, maxlength: 8000 }, v[c.id] || "");
      else if (c.tipo === "texto") inp = h("input", { maxlength: 300, value: v[c.id] || "" });
      else if (c.tipo === "data") inp = h("input", { type: "date", value: v[c.id] || "" });
      else if (c.tipo === "numero") inp = h("input", { type: "number", inputmode: "decimal", min: c.min, max: c.max, step: c.passo || "any", value: v[c.id] ?? "" });
      else if (c.tipo === "escala") {
        const out = h("output", {}, v[c.id] ?? "–");
        const r = h("input", { type: "range", min: 0, max: 10, step: 1, value: v[c.id] ?? 0, oninput: () => { out.textContent = r.value; r.dataset.tocado = "1"; } });
        if (v[c.id] != null) r.dataset.tocado = "1";
        inp = h("div", { class: "ins-escala" }, r, out, h("button", { type: "button", class: "bt bt-ghost bt-sm", onclick: () => { delete r.dataset.tocado; r.value = 0; out.textContent = "–"; } }, "Limpar"));
        inp._valor = () => r.dataset.tocado ? Number(r.value) : null;
      } else if (c.tipo === "opcao") inp = h("select", {}, h("option", { value: "" }, "—"), c.opcoes.map(([k, rot]) => h("option", { value: k, selected: v[c.id] === k }, rot)));
      else if (c.tipo === "multi") {
        inp = h("div", { class: "ins-multi" }, c.opcoes.map(([k, rot]) => h("label", {}, h("input", { type: "checkbox", value: k, checked: (v[c.id] || []).includes(k) }), h("span", {}, rot))));
        inp._valor = () => [...inp.querySelectorAll("input:checked")].map(x => x.value);
      }
      entradas[c.id] = { c, inp };
      return h("label", { class: "campo" + (c.tipo === "area" || c.tipo === "multi" ? " ins-largo" : "") }, h("span", {}, c.rotulo, c.un ? h("i", {}, ` (${c.un})`) : null), inp, c.dica ? h("small", {}, c.dica) : null);
    }))));
    const ler = () => {
      const o = {};
      for (const [id, { c, inp }] of Object.entries(entradas)) {
        const x = inp._valor ? inp._valor() : inp.value;
        if (x == null || x === "" || (Array.isArray(x) && !x.length)) continue;
        o[id] = c.tipo === "numero" ? Number(String(x).replace(",", ".")) : x;
      }
      return o;
    };
    const atualizarCalc = () => { const cs = calculos(tipo, ler()); calcBox.replaceChildren(cs.length ? [h("b", {}, "Cálculos de apoio"), cs.map(x => h("span", {}, h("small", {}, x.rotulo), x.valor, x.nota ? h("em", {}, x.nota) : null))] : null); };
    const salvar = h("button", { class: "bt bt-pri", type: "submit" }, ic("ok"), reg ? "Salvar alterações" : "Salvar registro");
    const f = h("form", { class: "ins-form", oninput: atualizarCalc, onchange: atualizarCalc, onsubmit: async e => {
      e.preventDefault(); msg(erro, "");
      const dados = ler();
      if (!Object.keys(dados).length) return msg(erro, "Preencha ao menos um campo.");
      await enviando(salvar, async () => {
        try {
          if (reg) await api(`/prof/instrumentos/item/${reg.id}`, { metodo: "PUT", dados: { data: data.value, dados } });
          else await api(`/prof/instrumentos/${paciente.id}`, { metodo: "POST", dados: { tipo, data: data.value, dados } });
          m.fechar(); toast("Registro salvo."); recarregar(tipo);
        } catch (er) { msg(erro, er.message); }
      });
    } },
      h("label", { class: "campo ins-data" }, h("span", {}, psi ? "Data da sessão" : "Data"), data),
      def.confidencial ? h("p", { class: "msg msg-info" }, ic("cadeado"), h("span", {}, "Registro confidencial: só você terá acesso.")) : null,
      secoes, calcBox, erro, h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => m.fechar() }, "Cancelar"), salvar));
    const m = modal(reg ? `Editar · ${def.nome}` : def.nome, paciente.nome, f, { largo: true });
    atualizarCalc();
  }

  const soUm = d.instrumentos.meus.length === 1 && !outros; // psicanálise: um instrumento só, sem grade repetida
  area.replaceChildren(h("div", { class: "ins" }, blocos, soUm ? null : [h("h3", { class: "ins-t" }, "Seus instrumentos"), grade, outros], detalhe));
  const inicial = aberto && INSTRUMENTOS[aberto] ? aberto : d.instrumentos.meus[0];
  if (inicial) abrir(inicial);
}

function valorTexto(c, x) {
  if (c.tipo === "opcao") return rotOp(c, x);
  if (c.tipo === "multi") return (x || []).map(k => rotOp(c, k)).join(", ");
  if (c.tipo === "data") return dataBR(x);
  if (c.tipo === "numero") return `${numBR(x)}${c.un ? " " + c.un : ""}`;
  if (c.tipo === "escala") return `${x}/10`;
  return String(x);
}

function painelSessoes(s) {
  if (!s) return card("Sessões", "cal", h("p", { class: "cx-nota" }, "Os registros de sessão formam aqui a frequência e a presença."));
  return h("div", { class: "kpis ins-kpis" },
    kpi("Sessões realizadas", String(s.sessoes), "cal", "", `${s.registros} registro(s)`),
    kpi("Presença", `${s.presenca}%`, "ok", s.presenca >= 80 ? "verde" : "amar", s.faltas ? `${s.faltas} falta(s)` : "Sem faltas"),
    kpi("Última sessão", dataBR(s.ultima), "relogio", "", `Desde ${dataBR(s.primeira)}`),
    kpi("Intervalo médio", s.intervaloMedio == null ? "–" : `${s.intervaloMedio} dias`, "hist"));
}

function painelAlinhamentoNutri(notas) {
  return card("Alinhamento interdisciplinar", "partilha", h("div", {},
    h("p", { class: "cx-nota" }, "Nota da psicanálise para o cuidado integrado, compartilhada com autorização do paciente. Não contém o conteúdo das sessões."),
    h("ul", { class: "ins-notas" }, notas.map(n => h("li", {}, h("p", {}, n.texto), h("small", {}, `${n.autor} · ${dataHoraBR(n.atualizadoEm)}`))))));
}

function painelAlinhamentoPsi(notas, paciente, aoMudar) {
  const editar = n => {
    const texto = h("textarea", { rows: 4, maxlength: 2000, placeholder: "Ex.: Paciente em acompanhamento. Combinamos acolher episódios de compulsão sem restrição rígida; sugerimos metas graduais." }, n?.texto || "");
    const aut = h("input", { type: "checkbox", checked: Boolean(n?.autorizado) });
    const conf = h("input", { type: "checkbox", checked: Boolean(n?.autorizado) });
    const erro = h("div"), bt = h("button", { class: "bt bt-pri", type: "submit" }, "Salvar nota");
    const m = modal(n ? "Editar nota de alinhamento" : "Nova nota de alinhamento", paciente.nome, h("form", { class: "ins-form", onsubmit: async e => {
      e.preventDefault(); msg(erro, "");
      const dados = { texto: texto.value, autorizado: aut.checked, confirmacao: conf.checked };
      await enviando(bt, async () => {
        try { await api(n ? `/prof/instrumentos/alinhamento/${n.id}` : `/prof/instrumentos/${paciente.id}/alinhamento`, { metodo: n ? "PUT" : "POST", dados }); m.fechar(); toast("Nota salva."); aoMudar(); }
        catch (er) { msg(erro, er.message); }
      });
    } },
      h("p", { class: "msg msg-aviso" }, ic("alerta"), h("span", {}, "Escreva só o necessário para o cuidado integrado. Não registre aqui o conteúdo íntimo das sessões.")),
      h("label", { class: "campo" }, h("span", {}, "Nota para a nutrição"), texto),
      h("label", { class: "check" }, aut, h("span", {}, "Compartilhar com a nutrição que atende este paciente")),
      h("label", { class: "check" }, conf, h("span", {}, "Confirmo que o paciente autorizou este compartilhamento para o cuidado integrado")),
      erro, h("div", { class: "modal-acoes" }, h("button", { type: "button", class: "bt bt-lin", onclick: () => m.fechar() }, "Cancelar"), bt)));
  };
  const lista = notas.length ? h("ul", { class: "ins-notas" }, notas.map(n => h("li", {},
    h("p", {}, n.texto),
    h("small", {}, n.autorizado ? h("span", { class: "etq etq-verde" }, "Compartilhada com a nutrição") : h("span", { class: "etq etq-cinza" }, "Não compartilhada"), ` · ${dataHoraBR(n.atualizadoEm)}`),
    h("div", { class: "acao" }, h("button", { class: "bt bt-ghost bt-sm", onclick: () => editar(n) }, ic("editar"), "Editar"),
      n.autorizado ? h("button", { class: "bt bt-ghost bt-sm", onclick: async () => {
        if (!await confirmar("Parar de compartilhar?", "A nutrição deixa de ver esta nota imediatamente.", "Parar de compartilhar")) return;
        try { await api(`/prof/instrumentos/alinhamento/${n.id}`, { metodo: "PUT", dados: { autorizado: false } }); toast("Compartilhamento revogado."); aoMudar(); } catch (er) { toast(er.message, true); }
      } }, ic("x"), "Revogar") : null))))
    : h("p", { class: "cx-nota" }, "Nenhuma nota. A nota é opcional e só vai para a nutrição quando o paciente autoriza.");
  return card("Nota de alinhamento interdisciplinar", "partilha", lista, h("button", { class: "bt bt-sec bt-sm", onclick: () => editar(null) }, "Nova nota"));
}
