// CORPUS CONNECT · Painel clínico do profissional: alertas de exames, adesão, retornos e indicadores anônimos
import { api, h, ic, numBR, dataBR, primeiro, msg, vazio, esqueleto, cabecalho, kpi, campo } from "/clinica/portal/nucleo.js";

const est = { aba: "exames", sexo: "", faixa: "", paciente: "" };
const SENT = { novo: ["1º resultado", "etq-cinza"], estavel: ["Estável", "etq-cinza"], melhora: ["Mais perto da faixa", "etq-verde"], piora: ["Mais longe da faixa", "etq-alerta"] };
const NIVEL = { sem: ["Sem registro na semana", "etq-alerta"], atencao: ["Precisa de atenção", "etq-amar"], boa: ["Boa adesão", "etq-verde"] };
const etq = (t, c) => h("span", { class: "etq sem-ponto " + c }, t);
const faixaTxt = (mi, ma) => mi != null && ma != null ? `${numBR(mi)} a ${numBR(ma)}` : mi != null ? `acima de ${numBR(mi)}` : ma != null ? `abaixo de ${numBR(ma)}` : "sem faixa";
const pct = v => v == null ? "–" : `${numBR(v)}%`;

export async function telaPainelClinico(el, { zap, nomeProf } = {}) {
  el.replaceChildren(cabecalho("Painel clínico", "Quem precisa da sua atenção hoje, em um só lugar."), esqueleto(4, 80));
  const d = await api("/prof/painel-clinico"), corpo = h("div");
  const abas = [["exames", "Exames", d.alertas.length], ["adesao", "Adesão", d.adesao.filter(a => a.nivel !== "boa").length], ["retorno", "Sem retorno", d.semRetorno.length], ["indicadores", "Indicadores", 0]];
  const seg = h("div", { class: "seg mb", role: "group", "aria-label": "Partes do painel" }, abas.map(([k, r, n]) => h("button", { type: "button", dados: { k }, onclick: () => { est.aba = k; pintar(); } }, r, n ? h("span", { class: "nx-n" }, String(n)) : null)));
  const ir = k => () => { est.aba = k; pintar(); seg.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
  const wa = (p, texto) => { const l = zap?.(p.telefone, `Olá, ${primeiro(p.nome)}! Aqui é ${nomeProf || "a equipe"}, da Clínica Corpus. ${texto}`); return l ? h("a", { class: "bt bt-lin bt-xs", href: l, target: "_blank", rel: "noopener" }, ic("zap"), "WhatsApp") : null; };
  function pintar() {
    seg.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === est.aba)));
    if (est.aba === "exames") corpo.replaceChildren(exames(d));
    if (est.aba === "adesao") corpo.replaceChildren(adesao(d, wa));
    if (est.aba === "retorno") corpo.replaceChildren(retorno(d, wa));
    if (est.aba === "indicadores") indicadores(corpo, d);
  }
  el.replaceChildren(cabecalho("Painel clínico", "Quem precisa da sua atenção hoje, em um só lugar."),
    h("div", { class: "grade g-4 mb" },
      kpi("Exames para olhar", String(d.alertas.length), "auditoria", d.alertas.length ? "amar" : "verde", "pacientes com valor fora da faixa ou da meta", ir("exames")),
      kpi("Sem registro na semana", String(d.adesao.filter(a => a.nivel === "sem").length), "alerta", "bege", "pacientes com plano ou metas", ir("adesao")),
      kpi("Sem retorno marcado", String(d.semRetorno.length), "cal", "", "há mais de 30 dias do atendimento", ir("retorno")),
      kpi("Pacientes ativos", String(d.pacientes), "users", "", "vinculados a você", () => { location.hash = "#pacientes"; })),
    seg, corpo);
  pintar();
}

function exames(d) {
  if (!d.alertas.length) return vazio("ok", "Nenhum exame fora da faixa", "Os alertas aparecem quando você registra resultados com a faixa do laboratório ou define metas na aba Exames do paciente.");
  return h("div", { class: "nx-lista" }, h("p", { class: "rot" }, "Último resultado de cada exame registrado por você. A faixa é a do laboratório; a meta é a que você definiu. Um alerta não é diagnóstico."),
    d.alertas.map(p => h("section", { class: "card" }, h("div", { class: "card-t" }, h("h3", {}, p.nome), h("div", { class: "acao" }, h("a", { class: "bt bt-lin bt-xs", href: `#pacientes/${p.id}/exames` }, ic("grafico"), "Ver evolução"))),
      h("ul", { class: "nx-ex" }, p.exames.map(e => { const meta = e.status === "subotimo";
        return h("li", {}, h("div", {}, h("b", {}, e.exame), h("small", {}, `${meta ? "Meta" : "Faixa"}: ${meta ? faixaTxt(e.metaMin, e.metaMax) : faixaTxt(e.min, e.max)} · ${dataBR(e.data)}`)),
          h("div", { class: "nx-val" + (meta ? "" : " fora") }, h("b", {}, numBR(e.valor), e.lado === "alto" ? " ↑" : e.lado === "baixo" ? " ↓" : ""), h("small", {}, e.unidade || "")),
          h("div", { class: "nx-sent" }, etq(...SENT[e.sentido]), e.anterior ? h("small", {}, `antes ${numBR(e.anterior.valor)} em ${dataBR(e.anterior.data)}`) : null)); })))));
}
function adesao(d, wa) {
  if (!d.adesao.length) return vazio("hist", "Nenhum paciente para acompanhar ainda", "Libere um plano alimentar ou metas para o paciente. A adesão aparece quando ele registra na área dele.");
  return h("div", { class: "nx-lista" }, h("p", { class: "rot" }, "Últimos 7 dias, pelo que o próprio paciente registrou. Quem não registra não é, por isso, quem não segue."),
    h("ul", { class: "lista" }, d.adesao.map(a => h("li", { class: "item branco nx-ad" },
      h("a", { class: "corpo", href: `#pacientes/${a.id}/diario` }, h("b", {}, a.nome), h("span", { class: "meta" }, h("span", {}, `${a.dias} de 7 dias com registro`), a.seguiu != null ? h("span", {}, `Dentro do plano: ${pct(a.seguiu)}`) : null, a.metas != null ? h("span", {}, `Metas: ${pct(a.metas)}`) : null,
        a.aguaMedia != null ? h("span", {}, `Água: ${numBR(Math.round(a.aguaMedia / 100) / 10)} L por dia${a.aguaMeta ? ` (meta ${numBR(Math.round(a.aguaMeta / 100) / 10)})` : ""}`) : null,
        a.diasSemRegistro == null ? h("span", {}, "Nada registrado nos últimos 60 dias") : a.diasSemRegistro > 2 ? h("span", {}, `Último registro há ${a.diasSemRegistro} dias`) : null)),
      h("div", { class: "dir" }, etq(...NIVEL[a.nivel]), a.nivel !== "boa" ? wa(a, "Passando para saber como estão as coisas com o seu acompanhamento. Precisa de algum ajuste no plano?") : null)))));
}
function retorno(d, wa) {
  if (!d.semRetorno.length) return vazio("calok", "Todos com retorno marcado", "Aqui aparecem pacientes atendidos há mais de 30 dias e sem consulta futura com você.");
  return h("div", { class: "nx-lista" }, h("p", { class: "rot" }, "Para o sistema avisar sozinho, ligue os lembretes na aba Diário da ficha de cada paciente."),
    h("ul", { class: "lista" }, d.semRetorno.map(p => h("li", { class: "item branco nx-ad" }, h("a", { class: "corpo", href: "#pacientes/" + p.id }, h("b", {}, p.nome), h("span", { class: "meta" }, `Último atendimento em ${dataBR(p.ultimo)}, há ${p.dias} dias`)),
      h("div", { class: "dir" }, wa(p, "Já está na hora do seu retorno. Qual dia fica melhor para você?"))))));
}

async function indicadores(corpo, d) {
  const sel = (k, ops, rot) => { const s = h("select", {}, ops.map(([v, r]) => h("option", { value: v, selected: est[k] === v }, r))); s.addEventListener("change", () => { est[k] = s.value; carregar(); }); return campo(rot, s); };
  const res = h("div"), aviso = h("div");
  const pacs = await api("/prof/pacientes").then(r => r.pacientes.filter(p => p.status !== "encerrado")).catch(() => []);
  if (!pacs.some(p => p.id === est.paciente)) est.paciente = "";
  corpo.replaceChildren(h("p", { class: "rot mb" }, "Números do conjunto dos seus pacientes, sem nomes. Grupos com menos de 5 pessoas ficam escondidos para ninguém ser identificado."),
    h("div", { class: "g3" }, sel("sexo", [["", "Todos"], ["F", "Feminino"], ["M", "Masculino"]], "Sexo"), sel("faixa", [["", "Todas"], ["0-17", "Até 17 anos"], ["18-39", "18 a 39"], ["40-59", "40 a 59"], ["60+", "60 ou mais"]], "Idade"),
      sel("paciente", [["", "Só o grupo"], ...pacs.map(p => [p.id, p.nome])], "Comparar um paciente")), aviso, res);
  let vez = 0;
  async function carregar() {
    const n = ++vez; msg(aviso, ""); res.replaceChildren(esqueleto(3, 60));
    let r; try { r = await api("/prof/painel-clinico/indicadores?" + new URLSearchParams({ sexo: est.sexo, faixa: est.faixa, paciente: est.paciente })); } catch (e) { if (n === vez) { res.replaceChildren(); msg(aviso, e.message); } return; }
    if (n !== vez) return;
    const com = r.metricas.filter(x => x.n || x.paciente != null), pac = Boolean(est.paciente), nome = primeiro(pacs.find(p => p.id === est.paciente)?.nome || "");
    if (!r.grupo && !pac) return res.replaceChildren(vazio("escudo", "Grupo pequeno demais", `São necessários pelo menos ${r.minimo} pacientes neste filtro.`));
    const v = (x, k) => x[k] == null ? "–" : numBR(x[k]);
    res.replaceChildren(h("section", { class: "card mb" }, h("div", { class: "card-t" }, ic("users"), h("h3", {}, r.grupo ? `Grupo de ${r.grupo} pacientes` : `Grupo com menos de ${r.minimo} pacientes`)),
      com.length ? h("div", { class: "tab-wrap" }, h("table", { class: "tabela nx-ind" }, h("thead", {}, h("tr", {}, h("th", {}, "Indicador"), h("th", { class: "num" }, "Metade do grupo está entre"), h("th", { class: "num" }, "Mediana"), pac ? h("th", { class: "num" }, nome) : null)),
        h("tbody", {}, com.map(x => h("tr", {}, h("td", {}, x.rotulo, h("small", {}, [x.un, x.n ? `${x.n} pacientes` : `menos de ${r.minimo} com este dado`].filter(Boolean).join(" · "))), h("td", { class: "num" }, x.n ? `${v(x, "p25")} a ${v(x, "p75")}` : "–"), h("td", { class: "num" }, h("b", {}, v(x, "mediana"))), pac ? h("td", { class: "num nx-pac" }, v(x, "paciente")) : null)))))
        : vazio("grafico", "Ainda não há dados suficientes", "Registre avaliações e exames. Cada indicador aparece com 5 pacientes ou mais.")),
      r.exames.length ? h("section", { class: "card" }, h("div", { class: "card-t" }, ic("auditoria"), h("h3", {}, "Exames fora da faixa no grupo")), h("ul", { class: "nx-barras" }, r.exames.map(x => { const b = h("i"); b.style.width = (x.pct ?? 0) + "%";
        return h("li", {}, h("span", {}, x.exame), h("div", {}, b), h("small", {}, x.pct == null ? `menos de ${r.minimo} de ${x.avaliados}` : `${x.pct}% de ${x.avaliados}`)); }))) : null);
  }
  carregar();
}
