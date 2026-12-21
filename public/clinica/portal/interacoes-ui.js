// CORPUS CONNECT · Painel de checagem de interações (prescrição de suplementos e manipulados)
import { h, ic, idade } from "/clinica/portal/nucleo.js";
import { analisar } from "/clinica/portal/interacoes.js";

// lerItens devolve [{ nome, dose, posologia }]; perfil é o do paciente (null em modelo da biblioteca)
export function painelInteracoes(lerItens, perfil) {
  const corpo = h("div"), el = h("section", { class: "card nx-inter", "aria-live": "polite" }, h("div", { class: "card-t" }, ic("escudo"), h("h3", {}, "Checagem de interações")), corpo);
  let timer;
  function pintar() {
    const itens = lerItens(), n = itens.filter(i => String(i.nome || "").trim()).length;
    const r = analisar({ itens, medicamentos: perfil?.medicamentos, alergias: perfil?.alergias, condicoes: perfil?.condicoes, idade: perfil?.nascimento ? parseInt(idade(perfil.nascimento), 10) : null });
    const falta = perfil ? [["medicamentos", "medicamentos em uso"], ["alergias", "alergias"], ["condicoes", "condições de saúde"]].filter(([k]) => !String(perfil[k] || "").trim()).map(x => x[1]) : [];
    corpo.replaceChildren(
      !n ? h("p", { class: "rot" }, "Escreva os itens: os alertas aparecem aqui.")
        : r.length ? h("ul", { class: "nx-alertas" }, r.map(x => h("li", { class: x.nivel === "alta" ? "alta" : "" }, ic(x.nivel === "alta" ? "alerta" : "info"), h("div", {}, h("b", {}, x.titulo), h("span", {}, x.texto)))))
          : h("p", { class: "msg msg-info" }, ic("info"), h("span", {}, "Nenhum alerta na lista do sistema para estes itens.")),
      falta.length ? h("p", { class: "msg msg-aviso" }, ic("alerta"), h("span", {}, `O cadastro do paciente está sem ${falta.join(", ").replace(/, ([^,]*)$/, " e $1")}. Pergunte antes de prescrever: a checagem depende disso.`)) : null,
      h("p", { class: "rot" }, "Lista curta de interações conhecidas e limites diários para adultos (DRI). Não substitui a consulta à bula e à literatura: a decisão é sua."));
  }
  const atualizar = () => { clearTimeout(timer); timer = setTimeout(pintar, 350); };
  pintar();
  return { el, atualizar };
}
