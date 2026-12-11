// CORPUS CONNECT · Central de exames
// Paciente ("Meus exames"): cada pedido com preparo, etapas, data da coleta, envio do laudo (PDF ou foto)
// e, no fim, o resumo que o profissional liberou. Profissional ("Central de exames"): todos os pedidos
// dos pacientes dele por etapa, com o que pede ação primeiro (laudo recebido, coleta feita).
// Nada é interpretado automaticamente: quem lê o laudo e decide é o profissional.
import { api, h, ic, dataBR, numBR, hoje, toast, msg, enviando, modal, campo, vazio, cabecalho, card, esqueleto } from "/clinica/portal/nucleo.js";
import { verItem, imprimir } from "/clinica/portal/nutri-ver.js";
import { verResumoExames, evolucaoExames } from "/clinica/portal/exames-paciente.js";
import { imprimirPedidoPaciente, imprimirPedidoProf } from "/clinica/portal/pedido-pdf.js";

export const ETAPAS = [["solicitado", "Solicitado"], ["agendado", "Coleta agendada"], ["coletado", "Coletado"], ["laudo", "Laudo enviado"], ["analise", "Em análise"], ["resultados", "Resultados lançados"], ["concluido", "Concluído"]];
const IDX = Object.fromEntries(ETAPAS.map(([k], i) => [k, i]));
const COR = { solicitado: "etq-cinza", agendado: "etq-azul", coletado: "etq-azul", laudo: "etq-amar", analise: "etq-amar", resultados: "etq-verde", concluido: "etq-verde" };
const AVS = { antropometria: "Antropometria", bioimpedancia: "Bioimpedância", recordatorio: "Recordatório alimentar", questionario: "Questionário", fotos: "Fotos de acompanhamento" };
const etq = (t, c) => h("span", { class: "etq " + c }, t);
const horaBR = iso => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

// linha do tempo com as 7 etapas; a atual em destaque
const CURTO = { agendado: "Agendado", laudo: "Laudo", analise: "Análise", resultados: "Resultados" };
export function trilha(status) {
  const at = IDX[status] ?? 0;
  return h("ol", { class: "exc-trilha", "aria-label": "Andamento do pedido" }, ETAPAS.map(([k, r], i) => h("li", { class: i < at ? "feito" : i === at ? "atual" : "", "aria-current": i === at ? "step" : null },
    h("i", {}, i < at ? ic("ok") : String(i + 1)), h("span", { title: r }, CURTO[k] || r))));
}
// avaliações do consultório pedidas junto com os exames, com a situação de cada uma
const AV_ST = { feito: ["Feita", "etq-verde", "ok"], pendente: ["A fazer", "etq-amar", "relogio"], dispensado: ["Dispensada", "etq-cinza", "x"] };
const avsPendentes = p => (p.avaliacoes || []).filter(a => a.status === "pendente").length;
function listaAvaliacoes(p, { prof = false, recarregar } = {}) {
  const avs = p.avaliacoes || [];
  if (!avs.length) return null;
  const pac = p.pacienteId || p.paciente_id;
  const marcar = (a, valor, ok) => async ev => { try { await enviando(ev.currentTarget, () => api(`/prof/exames/${p.id}/avaliacao`, { metodo: "POST", dados: { chave: a.chave, valor } })); toast(ok); recarregar?.(); } catch (e) { toast(e.message, true); } };
  const feitas = avs.filter(a => a.status !== "pendente").length;
  return h("div", { class: "exc-avs" },
    h("h4", { class: "exc-sub" }, ic("estetoscopio"), `No consultório · ${feitas} de ${avs.length}`),
    h("ul", {}, avs.map(a => { const [rot, cor, i] = AV_ST[a.status] || AV_ST.pendente;
      return h("li", { class: `exc-av ${a.status}${prof ? " com-a" : ""}` },
        h("span", { class: "exc-av-i" }, ic(i)),
        h("div", { class: "exc-av-t" }, h("b", {}, a.rotulo), h("small", { class: "rot" },
          a.status === "feito" ? `${a.manual ? "Marcada como feita" : "Registrada"} em ${dataBR(a.data)}` : a.status === "dispensado" ? "Não será necessária" :
            prof ? "Registre na ficha para dar baixa automática" : a.chave === "questionario" ? "Responda em Meu plano, se o profissional liberou" : "Feita no dia da consulta")),
        prof ? h("div", { class: "exc-av-a" },
          a.status === "pendente" ? [
            h("a", { class: "bt bt-sec bt-xs", href: `#pacientes/${pac}/ferramenta/${a.ferramenta}/novo` }, ic("mais"), "Registrar"),
            h("button", { class: "bt bt-ghost bt-xs", title: "Feita fora do sistema", onclick: marcar(a, "feito", `${a.rotulo} marcada como feita.`) }, "Já fiz"),
            h("button", { class: "bt bt-ghost bt-xs", onclick: marcar(a, "dispensado", `${a.rotulo} dispensada.`) }, "Dispensar")] :
          a.itemId ? h("a", { class: "bt bt-ghost bt-xs", href: `#pacientes/${pac}/ferramenta/${a.ferramenta}/${a.itemId}` }, ic("olho"), "Ver") :
          h("button", { class: "bt bt-ghost bt-xs", onclick: marcar(a, "pendente", "Avaliação voltou a ficar pendente.") }, "Desfazer")) : etq(rot, cor));
    })));
}
const totalExames = c => (c.exames || []).length + String(c.outros || "").split("\n").filter(x => x.trim()).length;

async function abrirLaudo(id) {
  try { const { url } = await api(`/documentos/${id}/link`, { metodo: "POST", dados: {} }); window.open(url, "_blank", "noopener"); }
  catch (e) { toast(e.message, true); }
}

// ================================================================== PACIENTE
export async function telaMeusExames(el, EU) {
  el.replaceChildren(esqueleto(3, 90));
  const d = await api("/paciente/exames");
  const recarregar = () => telaMeusExames(el, EU);
  const abertos = d.pedidos.filter(p => IDX[p.fluxo.status] < IDX.resultados), fechados = d.pedidos.filter(p => IDX[p.fluxo.status] >= IDX.resultados);
  el.replaceChildren(
    cabecalho("Meus exames", "Os exames que os seus profissionais pediram, o preparo de cada um e o andamento. Envie o laudo por aqui assim que ficar pronto."),
    d.resumos[0] ? h("section", { class: "card mb rx-card" }, h("div", { class: "card-t" }, ic("coracao"), h("h3", {}, d.resumos[0].titulo || "Resumo dos seus exames")),
      verResumoExames(d.resumos[0].conteudo, { profissional: d.resumos[0].profissional })) : null,
    abertos.length ? h("div", { class: "exc-lista" }, abertos.map(p => cartaoPaciente(p, EU, recarregar))) :
      card(null, null, vazio("auditoria", "Nenhum exame pendente", "Quando o profissional pedir exames, eles aparecem aqui com o preparo e o passo a passo.")),
    evolucaoExames(d.resultados),
    fechados.length ? h("section", { class: "card mb" }, h("div", { class: "card-t" }, ic("hist"), h("h3", {}, "Exames anteriores")),
      h("ul", { class: "lista" }, fechados.map(p => h("li", { class: "item branco" }, h("div", { class: "corpo" }, h("b", {}, p.titulo), h("span", { class: "meta" }, h("span", {}, dataBR(p.data)), h("span", {}, p.profissional), p.fluxo.coleta ? h("span", {}, `coleta ${dataBR(p.fluxo.coleta)}`) : null)),
        etq(p.fluxo.rotulo, COR[p.fluxo.status]), p.laudos.length ? h("button", { class: "bt bt-lin bt-xs", onclick: () => abrirLaudo(p.laudos[p.laudos.length - 1].id) }, ic("baixar"), "Laudo") : null)))) : null,
    d.resultados.length ? h("p", { class: "rot" }, "Os resultados que o profissional liberou também aparecem em Meu plano.") : null);
}

function cartaoPaciente(p, EU, recarregar) {
  const c = p.conteudo || {}, f = p.fluxo, at = IDX[f.status] ?? 0;
  const aviso = h("div");
  const enviarLaudo = () => {
    const arq = h("input", { type: "file", accept: "application/pdf,image/jpeg,image/png,image/webp", hidden: true });
    arq.addEventListener("change", async () => {
      const file = arq.files[0]; if (!file) return;
      if (file.size > 8 * 1024 * 1024) return msg(aviso, "Arquivo acima de 8 MB. Envie um PDF menor ou uma foto.");
      try { await api(`/paciente/exames/${p.id}/laudo`, { metodo: "PUT", corpo: file, headers: { "content-type": file.type } }); toast("Laudo enviado. O profissional foi avisado."); recarregar(); }
      catch (e) { msg(aviso, e.message); }
    });
    document.body.append(arq); arq.click(); setTimeout(() => arq.remove(), 60000);
  };
  const etapa = acao => {
    const data = h("input", { type: "date", name: "data", required: true, valor: acao === "coletei" ? hoje() : f.coleta || "", ...(acao === "coletei" ? { max: hoje() } : { min: hoje() }) });
    const lab = h("input", { name: "laboratorio", maxlength: 80, valor: f.laboratorio || "", placeholder: "Opcional" });
    const av = h("div"), fm = h("form", {}, av, h("div", { class: "g2" }, campo(acao === "coletei" ? "Dia da coleta" : "Dia marcado", data), campo("Laboratório", lab)), h("div", { class: "modal-acoes" }, h("button", { class: "bt bt-pri", type: "submit" }, "Salvar")));
    const m = modal(acao === "coletei" ? "Já fiz a coleta" : "Marcar a coleta", p.titulo, fm);
    fm.addEventListener("submit", async e => { e.preventDefault(); try { await enviando(fm.querySelector("[type=submit]"), () => api(`/paciente/exames/${p.id}/etapa`, { metodo: "POST", dados: { acao, data: data.value, laboratorio: lab.value } })); m.fechar(); toast("Pronto, anotado."); recarregar(); } catch (err) { msg(av, err.message); } });
  };
  const comProf = at >= IDX.analise;
  const acoes = comProf ? [h("p", { class: "rot" }, f.status === "analise" ? "O profissional está analisando os seus exames." : "Resultados lançados. O resumo aparece aqui quando o profissional liberar.")] : [
    at < IDX.agendado ? h("button", { class: "bt bt-sec bt-sm", onclick: () => etapa("agendar") }, ic("cal"), "Marcar a coleta") : null,
    at < IDX.coletado ? h("button", { class: "bt bt-sec bt-sm", onclick: () => etapa("coletei") }, ic("ok"), "Já fiz a coleta") : null,
    h("button", { class: "bt bt-pri bt-sm", onclick: enviarLaudo }, ic("subir"), p.laudos.length ? "Enviar outro arquivo" : "Enviar laudo")];
  return h("section", { class: "card exc-card" },
    h("div", { class: "exc-cab" }, h("div", {}, h("h3", {}, p.titulo), h("small", { class: "rot" }, `${p.profissional}${p.registro ? " · " + p.registro : ""} · pedido em ${dataBR(p.data)}`)), etq(f.rotulo, COR[f.status])),
    trilha(f.status), aviso,
    h("div", { class: "exc-corpo" },
      h("div", {}, h("h4", { class: "exc-sub" }, `${totalExames(c)} exame${totalExames(c) === 1 ? "" : "s"}`), h("ul", { class: "exc-ex" }, (c.exames || []).map(e => h("li", {}, e)), String(c.outros || "").split("\n").filter(x => x.trim()).map(e => h("li", {}, e.trim()))),
        (p.avaliacoes || []).length ? listaAvaliacoes(p) : (c.avaliacoes || []).length ? [h("h4", { class: "exc-sub" }, "No consultório"), h("ul", { class: "exc-ex" }, c.avaliacoes.map(a => h("li", {}, AVS[a] || a)))] : null),
      h("div", { class: "exc-prep" }, h("h4", { class: "exc-sub" }, ic("info"), "Preparo"),
        c.jejum ? h("p", {}, h("b", {}, c.jejum)) : null, c.preparo ? h("p", { class: "pre" }, c.preparo) : null,
        !c.jejum && !c.preparo ? h("p", { class: "rot" }, "Siga as orientações do laboratório.") : null,
        c.prazo ? h("p", { class: "rot" }, `Fazer até ${dataBR(c.prazo)}.`) : null,
        f.coleta ? h("p", { class: "exc-coleta" }, ic("cal"), `${at >= IDX.coletado ? "Coleta feita em" : "Coleta marcada para"} ${dataBR(f.coleta)}${f.laboratorio ? " · " + f.laboratorio : ""}`) : null)),
    p.laudos.length ? h("div", { class: "exc-laudos" }, p.laudos.map(l => h("button", { class: "chip", onclick: () => abrirLaudo(l.id) }, ic("doc"), `${l.tipo?.toUpperCase() || "Arquivo"} · ${horaBR(l.data)}`))) : null,
    h("div", { class: "exc-acoes" }, ...acoes, h("button", { class: "bt bt-ghost bt-sm", onclick: () => imprimirPedidoPaciente(p) }, ic("baixar"), "Pedido em PDF")));
}

// ================================================================== PROFISSIONAL
const FILTROS = [["acao", "Pedem ação"], ["consultorio", "Avaliações a fazer"], ["coleta", "Aguardando coleta"], ["andamento", "Em análise"], ["fechados", "Concluídos"], ["todos", "Todos"]];
const noFiltro = (p, f) => { const s = p.fluxo.status;
  return f === "todos" ? true : f === "consultorio" ? s !== "concluido" && avsPendentes(p) > 0 : f === "acao" ? (s === "laudo" || s === "coletado") : f === "coleta" ? (s === "solicitado" || s === "agendado") : f === "andamento" ? (s === "analise" || s === "resultados") : s === "concluido"; };
let FILTRO = "acao";

export async function telaCentralExames(el) {
  el.replaceChildren(esqueleto(3, 70));
  const d = await api("/prof/exames/central");
  const desenhar = () => {
    const conta = Object.fromEntries(FILTROS.map(([k]) => [k, d.pedidos.filter(p => noFiltro(p, k)).length]));
    const lista = d.pedidos.filter(p => noFiltro(p, FILTRO)).sort((a, b) => String(b.fluxo.em).localeCompare(String(a.fluxo.em)));
    el.replaceChildren(
      cabecalho("Central de exames", "Todos os pedidos de exames dos seus pacientes, do pedido ao resultado. Quando o paciente envia o laudo ou faz a coleta, o pedido sobe para \"Pedem ação\"."),
      h("div", { class: "exc-kpis" }, [["acao", "Pedem ação", "alerta"], ["consultorio", "Avaliações a fazer", "estetoscopio"], ["coleta", "Aguardando coleta", "cal"], ["andamento", "Em análise", "relogio"], ["fechados", "Concluídos", "ok"]].map(([k, r, i]) =>
        h("button", { type: "button", class: "exc-kpi" + (FILTRO === k ? " on" : ""), onclick: () => { FILTRO = k; desenhar(); } }, ic(i), h("b", {}, String(conta[k])), h("small", {}, r)))),
      h("div", { class: "seg mb", role: "tablist" }, FILTROS.map(([k, r]) => h("button", { role: "tab", "aria-pressed": String(FILTRO === k), onclick: () => { FILTRO = k; desenhar(); } }, `${r} (${conta[k]})`))),
      lista.length ? h("div", { class: "exc-lista" }, lista.map(p => cartaoProf(p, () => telaCentralExames(el)))) :
        card(null, null, vazio("auditoria", d.pedidos.length ? "Nada nesta etapa" : "Nenhum pedido de exames ainda", d.pedidos.length ? "Escolha outra etapa acima." : "Crie um pedido na ficha do paciente (aba Nutrição > Pedido de exames) e libere para ele acompanhar por aqui.")));
  };
  desenhar();
}

export function cartaoProf(p, recarregar, { ficha = false } = {}) {
  const c = p.conteudo || {}, f = p.fluxo;
  const mudar = (status, ok) => async ev => { try { await enviando(ev.currentTarget, () => api(`/prof/exames/${p.id}/etapa`, { metodo: "POST", dados: { status } })); toast(ok); recarregar(); } catch (e) { toast(e.message, true); } };
  const lancar = () => { sessionStorage.setItem("corpus_pedido", p.id); location.hash = `#pacientes/${p.pacienteId || p.paciente_id}/ferramenta/exames/novo`; };
  const ult = f.eventos[f.eventos.length - 1];
  return h("section", { class: "card exc-card exc-prof" },
    h("div", { class: "exc-cab" }, h("div", {}, ficha ? null : h("a", { class: "exc-pac", href: `#pacientes/${p.pacienteId}/exames` }, p.paciente || "Paciente"), h("h3", {}, p.titulo),
      h("small", { class: "rot" }, `Pedido em ${dataBR(p.data)} · ${totalExames(c)} exame(s)${(c.avaliacoes || []).length ? ` · ${c.avaliacoes.length} avaliação(ões)` : ""}${p.liberado ? "" : " · ainda não liberado ao paciente"}`)),
      h("div", { class: "exc-etqs" }, etq(f.rotulo, COR[f.status]), avsPendentes(p) && f.status !== "concluido" ? etq(`${avsPendentes(p)} avaliação(ões) a fazer`, "etq-amar") : null)),
    trilha(f.status),
    ult ? h("p", { class: "exc-ult" }, ic(ult.quem === "paciente" ? "user" : ult.quem === "sistema" ? "info" : "estetoscopio"), `${ult.quem === "paciente" ? "Paciente" : ult.quem === "sistema" ? "Sistema" : "Você"}: ${ult.texto} · ${horaBR(ult.em)}`) : null,
    p.laudos.length ? h("div", { class: "exc-laudos" }, p.laudos.map(l => h("button", { class: "chip", onclick: () => abrirLaudo(l.id) }, ic("doc"), `Laudo ${l.tipo?.toUpperCase() || ""} · ${horaBR(l.data)}`))) : null,
    f.status !== "concluido" ? listaAvaliacoes(p, { prof: true, recarregar }) : null,
    h("div", { class: "exc-acoes" },
      !p.liberado ? h("button", { class: "bt bt-sec bt-sm", onclick: async ev => { try { await enviando(ev.currentTarget, () => api(`/prof/nutri/item/${p.id}/liberar`, { metodo: "POST", dados: { liberar: true } })); toast("Pedido liberado. O paciente já vê o preparo e as etapas."); recarregar(); } catch (e) { toast(e.message, true); } } }, ic("olho"), "Liberar ao paciente") : null,
      f.status !== "analise" && IDX[f.status] < IDX.resultados ? h("button", { class: "bt bt-sec bt-sm", onclick: mudar("analise", "Pedido em análise.") }, ic("relogio"), "Marcar em análise") : null,
      IDX[f.status] < IDX.resultados ? h("button", { class: "bt bt-pri bt-sm", onclick: lancar }, ic("editar"), "Lançar resultados") : null,
      f.status === "resultados" ? h("a", { class: "bt bt-pri bt-sm", href: `#pacientes/${p.pacienteId || p.paciente_id}/exames`, onclick: () => sessionStorage.setItem("corpus_ir_resumo", "1") }, ic("coracao"), "Montar resumo ao paciente") : null,
      IDX[f.status] >= IDX.resultados && f.status !== "concluido" ? h("button", { class: "bt bt-sec bt-sm", onclick: mudar("concluido", "Pedido concluído. O paciente foi avisado.") }, ic("ok"), "Concluir") : null,
      f.status === "concluido" ? h("button", { class: "bt bt-ghost bt-sm", onclick: mudar("analise", "Pedido reaberto.") }, "Reabrir") : null,
      h("button", { class: "bt bt-ghost bt-sm", onclick: () => imprimirPedidoProf({ id: p.id, c, titulo: p.titulo, data: p.data, pacienteNome: p.paciente }) }, ic("baixar"), "PDF"),
      h("a", { class: "bt bt-ghost bt-sm", href: `#pacientes/${p.pacienteId || p.paciente_id}/ferramenta/pedido_exames/${p.id}` }, ic("doc"), "Ver pedido")));
}

// faixa de pedidos no topo da aba Exames da ficha
export async function pedidosDaFicha(pac) {
  const d = await api(`/prof/exames/paciente/${encodeURIComponent(pac.id)}`);
  const abertos = d.pedidos.filter(p => p.fluxo.status !== "concluido");
  if (!d.pedidos.length) return null;
  const el = h("section", { class: "card mb exc-ficha" }, h("div", { class: "card-t" }, ic("auditoria"), h("h3", {}, "Pedidos de exames"), h("div", { class: "acao" }, h("a", { class: "bt bt-lin bt-sm", href: "#exames" }, "Central de exames"))));
  const recarregar = async () => { const novo = await pedidosDaFicha(pac); el.replaceWith(novo || h("div")); };
  el.append(abertos.length ? h("div", { class: "exc-lista" }, abertos.map(p => cartaoProf({ ...p, pacienteId: pac.id }, recarregar, { ficha: true }))) : h("p", { class: "rot" }, "Todos os pedidos estão concluídos."));
  return el;
}
