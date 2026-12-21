// CORPUS CONNECT · Checagem de interações de suplementos e manipulados
// Módulo puro (sem tela nem servidor), usado na prescrição do portal e no NutriOS.
// Compara o que está sendo prescrito com os medicamentos, as alergias e as condições registradas, com os
// outros itens da mesma prescrição e com os limites superiores toleráveis (UL) das DRIs para adultos.
// É uma lista curta de interações bem descritas, para lembrar o profissional de conferir. NÃO é completa:
// a ausência de alerta não quer dizer ausência de interação. O sistema não bloqueia nem muda a prescrição.
// Bases: DRIs (Institute of Medicine / National Academies) e fichas do NIH Office of Dietary Supplements.
const semAc = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// suplementos e ativos: [nome para mostrar, padrão]
const S = {
  ferro: ["Ferro", /\bferro\b|ferroso|ferrico|bisglicinato de fe\b|ferr(o|in)?lipossom/], calcio: ["Cálcio", /\bcalcio\b/], magnesio: ["Magnésio", /magnesio/], zinco: ["Zinco", /\bzinco\b/],
  cobre: ["Cobre", /\bcobre\b/], selenio: ["Selênio", /selenio|selenometionina/], iodo: ["Iodo", /\biodo\b|iodeto|\bkelp\b|\blugol\b/], potassio: ["Potássio", /cloreto de potassio|citrato de potassio|gluconato de potassio|^\s*potassio\b/], cromo: ["Cromo", /\bcromo\b/],
  vitA: ["Vitamina A", /vitamina a\b|retinol|palmitato de retin/], vitD: ["Vitamina D", /vitamina d\d?\b|colecalciferol|\bvit\.? ?d3?\b/], vitE: ["Vitamina E", /vitamina e\b|tocoferol/], vitK: ["Vitamina K", /vitamina k\d?\b|menaquinona|fitomenadiona|\bmk-?7\b/],
  vitC: ["Vitamina C", /vitamina c\b|acido ascorbico|ascorbato/], b6: ["Vitamina B6", /vitamina b6|piridoxina|piridoxal/], niacina: ["Niacina", /niacina|acido nicotinico|nicotinamida|vitamina b3/], folico: ["Ácido fólico", /acido folico|metilfolato|\bfolato\b|vitamina b9/], biotina: ["Biotina", /biotina|vitamina b7/],
  omega3: ["Ômega-3", /omega ?-?3|oleo de peixe|\bepa\b|\bdha\b|oleo de krill/], curcuma: ["Cúrcuma", /curcuma|curcumina/], ginkgo: ["Ginkgo biloba", /ginkgo|ginco biloba/], alho: ["Extrato de alho", /\balho\b|allium sativum/], gengibre: ["Gengibre", /gengibre|zingiber/], ginseng: ["Ginseng", /ginseng/],
  hiperico: ["Hipérico (erva-de-são-joão)", /hiperico|hypericum|erva[- ]de[- ]sao[- ]joao/], htp: ["5-HTP ou triptofano", /5-? ?htp|hidroxitriptofano|griffonia|triptofano/], sedativo: ["Fitoterápico calmante", /valeriana|passiflora|kava|mulungu|melissa/], melatonina: ["Melatonina", /melatonina/],
  estimulante: ["Cafeína ou estimulante", /cafeina|guarana|sinefrina|citrus aurantium|laranja amarga|pre-?treino|ioimbina|yohimb/], chaVerde: ["Extrato de chá verde", /cha verde|camellia sinensis|\begcg\b/], berberina: ["Berberina", /berberina/], arrozVermelho: ["Arroz vermelho fermentado", /arroz vermelho|monacolina|red yeast/],
  ashwagandha: ["Ashwagandha", /ashwagandha|withania/], alcacuz: ["Alcaçuz", /alcacuz|glycyrrhiza/], fibra: ["Fibra solúvel", /psyllium|psilio|glucomanano|goma guar/], creatina: ["Creatina", /creatina/], whey: ["Proteína do leite", /whey|proteina do soro|caseina|albumina e whey/], sojaP: ["Derivado de soja", /proteina (isolada )?de soja|isoflavona|lecitina de soja/],
  glucosamina: ["Glucosamina ou quitosana", /glucosamina|quitosana/], probiotico: ["Probiótico", /probiotic|lactobacil|bifidobact|saccharomyces/], coq10: ["Coenzima Q10", /coenzima q|coq ?10|ubiquinol|ubiquinona/]
};
// medicamentos por grupo
const M = {
  varfarina: ["varfarina", /varfarina|warfarin|marevan|coumadin/], doac: ["anticoagulante", /rivaroxaban|apixaban|dabigatran|edoxaban|xarelto|eliquis|pradaxa|enoxaparina|heparina/], antiplaq: ["antiagregante", /\baas\b|acetilsalicilico|aspirina|clopidogrel|ticagrelor|prasugrel|somalgin/],
  tireoide: ["levotiroxina", /levotiroxina|\bpuran\b|synthroid|euthyrox|levoid/], serotonina: ["antidepressivo ou outro serotoninérgico", /fluoxetina|sertralina|escitalopram|citalopram|paroxetina|venlafaxina|duloxetina|trazodona|fluvoxamina|vortioxetina|tramadol|amitriptilina|nortriptilina|clomipramina|tranilcipromina|selegilina|sumatriptan/],
  diabetes: ["medicamento para diabetes", /insulina|metformina|glifage|glibenclamida|gliclazida|glimepirida|empagliflozina|dapagliflozina|sitagliptina|linagliptina|vildagliptina|semaglutida|liraglutida|dulaglutida|tirzepatida/], metformina: ["metformina", /metformina|glifage/],
  poupadorK: ["medicamento que retém potássio", /enalapril|captopril|ramipril|lisinopril|perindopril|losartan|valsartan|olmesartan|candesartan|telmisartan|irbesartan|espironolactona|aldactone|eplerenona|amilorida/], tiazidico: ["diurético tiazídico", /hidroclorotiazida|clortalidona|indapamida/],
  pressao: ["medicamento para pressão", /enalapril|captopril|ramipril|lisinopril|losartan|valsartan|olmesartan|candesartan|telmisartan|anlodipino|atenolol|metoprolol|propranolol|carvedilol|hidroclorotiazida|clortalidona|clonidina|bisoprolol/],
  antibiotico: ["antibiótico (quinolona ou tetraciclina)", /ciprofloxacin|levofloxacin|norfloxacin|moxifloxacin|doxiciclina|tetraciclina|minociclina/], bifosfonato: ["bisfosfonato", /alendronato|risedronato|ibandronato/], estatina: ["estatina", /sinvastatina|atorvastatina|rosuvastatina|pravastatina|pitavastatina/],
  digoxina: ["digoxina", /digoxina/], imuno: ["imunossupressor", /ciclosporina|tacrolimo|sirolimo|micofenolato|azatioprina|everolimo/], contraceptivo: ["anticoncepcional hormonal", /anticoncepcional|etinilestradiol|levonorgestrel|drospirenona|desogestrel|gestodeno|dienogeste/],
  convulsao: ["anticonvulsivante", /fenitoina|carbamazepina|fenobarbital|valpro|primidona/], levodopa: ["levodopa", /levodopa|prolopa/], sedativoM: ["calmante ou indutor do sono", /clonazepam|rivotril|alprazolam|diazepam|lorazepam|bromazepam|zolpidem|zopiclona|eszopiclona|quetiapina/],
  isotretinoina: ["isotretinoína", /isotretinoina|roacutan|acitretina/], litio: ["lítio", /\blitio\b|carbolitium/], ibp: ["protetor gástrico", /omeprazol|pantoprazol|esomeprazol|lansoprazol|rabeprazol/]
};
// condições registradas
const C = {
  gestante: ["gestação", /gestante|gravid|gestacao/], lactante: ["amamentação", /lactante|amament|lactacao/], renal: ["doença renal", /(doenca|insuficiencia|falencia|lesao) renal|renal cronic|nefropat|dialise|\bdrc\b/], calculoRenal: ["cálculo renal", /calculo renal|pedra nos rins|nefrolitiase|litiase renal/], hepatica: ["doença hepática", /cirrose|hepatite|insuficiencia hepatica|doenca hepatica/],
  hemocromatose: ["hemocromatose ou excesso de ferro", /hemocromatose|sobrecarga de ferro/], hipertensao: ["hipertensão", /hipertens|pressao alta/], arritmia: ["arritmia", /arritmia|fibrilacao/], tireoideC: ["doença da tireoide", /hashimoto|hipotireoid|hipertireoid|graves|tireoid/], cirurgia: ["cirurgia próxima", /cirurgia marcada|pre-?operatorio|vai operar/],
  imunossupressao: ["imunossupressão", /imunossupr|transplant|quimioterap|neutropen/], convulsaoC: ["epilepsia", /epilepsia|convuls/], calcemia: ["cálcio alto no sangue", /hipercalcemia|hiperparatireoid|sarcoidose/]
};
const A = [["peixe ou frutos do mar", /peixe|frutos do mar|camarao|crustace|marisco/, ["omega3", "glucosamina"]], ["leite", /leite|caseina|aplv|lactose/, ["whey"]], ["soja", /soja/, ["sojaP"]]];

// [suplementos, medicamentos, nível, texto]
const R_MED = [
  [["vitK"], ["varfarina"], "alta", "A vitamina K reduz o efeito da varfarina. Não inicie nem mude a dose sem o médico, com controle de INR."],
  [["omega3", "curcuma", "ginkgo", "alho", "gengibre", "ginseng", "vitE"], ["varfarina", "doac", "antiplaq"], "alta", "Pode somar efeito sobre a coagulação e aumentar o risco de sangramento, principalmente em dose alta."],
  [["coq10", "chaVerde"], ["varfarina"], "media", "Há relatos de redução do efeito da varfarina. Combine com o médico o controle de INR."],
  [["hiperico"], ["serotonina"], "alta", "Risco de síndrome serotoninérgica. Evite a associação."],
  [["htp"], ["serotonina"], "alta", "Risco de síndrome serotoninérgica. Evite a associação sem o médico."],
  [["hiperico"], ["varfarina", "doac", "imuno", "contraceptivo", "digoxina", "convulsao", "estatina", "ibp"], "alta", "O hipérico acelera a eliminação de vários medicamentos e pode reduzir o efeito deste."],
  [["ferro", "calcio", "magnesio", "zinco"], ["tireoide"], "media", "Reduz a absorção da levotiroxina. Separe por pelo menos 4 horas."],
  [["fibra"], ["tireoide", "digoxina", "diabetes"], "media", "Pode reduzir a absorção do medicamento. Separe os horários."],
  [["biotina"], ["tireoide"], "media", "A biotina em dose alta altera exames de tireoide. Oriente a suspender antes da coleta, conforme o laboratório."],
  [["ashwagandha"], ["tireoide", "imuno", "sedativoM"], "media", "A ashwagandha pode mexer na função da tireoide, no sistema imune e na sedação. Converse com o médico."],
  [["ferro", "calcio", "magnesio", "zinco"], ["antibiotico"], "alta", "O mineral se liga ao antibiótico e reduz a absorção. Separe os horários conforme a bula."],
  [["ferro", "calcio", "magnesio", "zinco"], ["bifosfonato"], "alta", "Impede a absorção do bisfosfonato. Não tome no mesmo horário: siga o intervalo da bula."],
  [["ferro"], ["levodopa"], "media", "O ferro reduz a absorção da levodopa. Separe os horários."],
  [["b6"], ["levodopa", "convulsao"], "media", "Em dose alta, a vitamina B6 pode reduzir o efeito do medicamento. Confirme a formulação com o médico."],
  [["folico"], ["convulsao"], "media", "O ácido fólico em dose alta pode reduzir o nível do anticonvulsivante. Combine com o médico."],
  [["potassio"], ["poupadorK"], "alta", "Risco de potássio alto no sangue. Só com o médico e exame de controle."],
  [["calcio", "vitD"], ["tiazidico"], "media", "Pode elevar o cálcio no sangue. Vale acompanhar com exame."],
  [["calcio", "vitD"], ["digoxina"], "media", "Cálcio alto no sangue aumenta o risco de arritmia com digoxina."],
  [["alcacuz"], ["pressao", "digoxina", "tiazidico"], "alta", "O alcaçuz pode subir a pressão e baixar o potássio."],
  [["estimulante"], ["pressao", "serotonina"], "media", "Pode aumentar pressão, frequência cardíaca e ansiedade."],
  [["berberina", "cromo", "ginseng"], ["diabetes"], "media", "Pode somar efeito na glicose. Oriente a monitorar e avisar o médico."],
  [["berberina"], ["imuno", "estatina"], "media", "A berberina pode aumentar o nível do medicamento no sangue."],
  [["arrozVermelho"], ["estatina"], "alta", "Contém substância igual à lovastatina: soma o efeito e o risco muscular. Evite a associação."],
  [["niacina"], ["estatina"], "media", "Em dose alta, aumenta o risco de dor e lesão muscular."],
  [["vitA"], ["isotretinoina"], "alta", "Risco de toxicidade por vitamina A. Não associe."],
  [["sedativo", "melatonina"], ["sedativoM"], "media", "Soma o efeito de sonolência. Cuidado com direção e quedas."],
  [["melatonina"], ["varfarina", "doac"], "media", "Há relatos de aumento do efeito do anticoagulante."],
  [["probiotico"], ["imuno"], "media", "Em pessoas imunossuprimidas, probióticos exigem avaliação do médico."],
  [["iodo"], ["tireoide", "litio"], "media", "O iodo pode alterar a função da tireoide."]
];
const R_COND = [
  [["vitA"], ["gestante"], "alta", "Vitamina A pronta (retinol) em excesso é teratogênica. Fique dentro do limite de 3.000 µg por dia, somando a alimentação."],
  [["hiperico", "ashwagandha", "berberina", "sedativo", "ginkgo", "ginseng", "arrozVermelho", "curcuma", "chaVerde", "htp", "melatonina"], ["gestante", "lactante"], "alta", "Sem segurança estabelecida nesta fase. Evite sem avaliação do médico."],
  [["estimulante"], ["gestante", "lactante"], "alta", "Limite a cafeína a cerca de 200 mg por dia, somando café e chás. Evite outros estimulantes."],
  [["potassio", "magnesio"], ["renal"], "alta", "Com função renal reduzida, o mineral pode se acumular. Só com o médico."],
  [["creatina", "whey", "vitC", "vitA"], ["renal"], "media", "Precisa de avaliação da função renal antes do uso."],
  [["vitC", "calcio", "vitD"], ["calculoRenal"], "media", "Pode favorecer cálculo renal em pessoas predispostas. Avalie dose e exames."],
  [["ferro", "vitC"], ["hemocromatose"], "alta", "Aumenta a carga ou a absorção de ferro."],
  [["chaVerde", "arrozVermelho", "ashwagandha", "vitA", "niacina"], ["hepatica"], "alta", "Há relatos de lesão no fígado. Evite sem o médico."],
  [["estimulante", "alcacuz"], ["hipertensao", "arritmia"], "alta", "Pode aumentar a pressão ou provocar arritmia."],
  [["iodo", "ashwagandha"], ["tireoideC"], "media", "Pode alterar a função da tireoide. Converse com o médico."],
  [["biotina"], ["tireoideC"], "media", "A biotina em dose alta altera exames de tireoide. Oriente a suspender antes da coleta, conforme o laboratório."],
  [["omega3", "curcuma", "ginkgo", "alho", "gengibre", "ginseng", "vitE"], ["cirurgia"], "media", "Costuma ser suspenso antes de cirurgia por causa da coagulação. Combine com o cirurgião."],
  [["probiotico"], ["imunossupressao"], "alta", "Em pessoas imunossuprimidas, probióticos exigem avaliação do médico."],
  [["ginkgo", "estimulante"], ["convulsaoC"], "media", "Pode favorecer crises em pessoas predispostas."],
  [["calcio", "vitD", "vitA"], ["calcemia"], "alta", "Pode elevar ainda mais o cálcio no sangue."]
];
const R_SUP = [
  ["ferro", "calcio", "media", "O cálcio reduz a absorção do ferro. Separe por cerca de 2 horas."], ["ferro", "zinco", "media", "Em jejum e em dose alta, um reduz a absorção do outro. Separe os horários."], ["ferro", "chaVerde", "media", "O chá verde reduz a absorção do ferro. Separe os horários."],
  ["calcio", "zinco", "media", "Cálcio em dose alta pode reduzir a absorção do zinco. Separe os horários."], ["zinco", "cobre", "media", "Zinco em dose alta por muito tempo reduz o cobre. Confira a proporção e a duração."], ["calcio", "magnesio", "media", "Em doses altas, competem pela absorção. Prefira horários diferentes."],
  ["hiperico", "htp", "alta", "Os dois aumentam a serotonina. Evite a associação."], ["sedativo", "melatonina", "media", "Soma o efeito de sonolência."], ["estimulante", "chaVerde", "media", "Soma a cafeína do dia. Confira o total."], ["fibra", "ferro", "media", "A fibra pode reduzir a absorção do mineral. Separe os horários."]
];

// limites superiores toleráveis (UL) de adultos: [limite, unidade, observação, UI por unidade]
const UL = {
  vitD: [4000, "UI", "", 40], vitA: [3000, "µg", "retinol", 1 / .3], b6: [100, "mg"], zinco: [40, "mg", "elemento"], selenio: [400, "µg"], ferro: [45, "mg", "elemento"], iodo: [1100, "µg"], niacina: [35, "mg", "de suplemento"], folico: [1000, "µg", "forma sintética"],
  calcio: [2500, "mg", "elemento"], magnesio: [350, "mg", "elemento, só o do suplemento"], cobre: [10, "mg"], vitE: [1000, "mg", "", 1.49], vitC: [2000, "mg"]
};
const EM_MG = { g: 1000, mg: 1, mcg: .001, "µg": .001, ug: .001 };
const numero = s => { s = String(s); return Number(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(",", ".")); };
const QTD = /(\d+(?:[.,]\d+)*)\s*(mcg|µg|μg|ug|mg|g|ui|iu)\b/;
const CAPS = /(\d+)\s*(caps|comp|gota|unid|tablete|sache)/;
const numBR = v => (Math.round(v * 10) / 10).toLocaleString("pt-BR");

// vezes por dia a partir da posologia escrita
export function vezesPorDia(t) {
  const s = semAc(t); let m;
  if (/dias? alternados?|dia sim/.test(s)) return .5;
  if ((m = s.match(/(\d+)?\s*(?:x|vez(?:es)?)?\s*(?:por|na|\/|a cada)\s*semana|semanal/))) return (Number(m[1]) || 1) / 7;
  if (/quinzenal/.test(s)) return 1 / 15; if (/mensal|por mes|ao mes/.test(s)) return 1 / 30;
  if ((m = s.match(/(\d{1,2})\s*(?:\/|em)\s*\1\s*h/)) || (m = s.match(/a cada\s*(\d{1,2})\s*h/))) return Math.max(1, Math.round(24 / Number(m[1])));
  if ((m = s.match(/(\d+)\s*(?:x|vez(?:es)?)\b/))) return Math.min(8, Number(m[1]) || 1);
  if (/duas vezes/.test(s)) return 2; if (/tres vezes/.test(s)) return 3;
  return 1;
}
// quantidade diária de um nutriente em um item, na unidade do limite (null quando não dá para saber)
function doseDiaria(k, it, unico) {
  const [, un, , ui] = UL[k], nome = String(it.nome || "").toLowerCase().normalize("NFC"), dose = String(it.dose || "").toLowerCase().normalize("NFC");
  let m = unico ? dose.match(QTD) : null, mult = 1;
  if (m) { const cap = semAc(it.posologia).match(CAPS); if (cap && !/gota/.test(cap[2])) mult = Number(cap[1]); }
  if (!m) {
    // procura a quantidade logo depois do nome do nutriente, sem passar para o próximo ativo
    const base = semAc(nome), i = base.search(S[k][1]); if (i < 0) return null;
    m = base.slice(i).split(/\+|;|\n|, (?=[a-z])/)[0].match(QTD) || (unico ? base.match(QTD) : null);
    const cap = (semAc(dose).match(CAPS) || semAc(it.posologia).match(CAPS)); if (cap && m) mult = /gota/.test(cap[2]) ? NaN : Number(cap[1]);
  }
  if (!m) return null;
  const v = numero(m[1]) * mult * vezesPorDia(`${it.posologia || ""} ${/\d\s*(x|vez)|semana|\dh/.test(dose) ? dose : ""}`), u = m[2].replace("μg", "µg");
  if (!Number.isFinite(v)) return null;
  if (u === "ui" || u === "iu") return un === "UI" ? v : ui ? v / ui : null;
  const mg = v * EM_MG[u];
  return un === "UI" ? mg * 1000 * ui : un === "µg" ? mg * 1000 : mg;
}

// itens: [{ nome, dose, posologia }]; medicamentos, alergias e condicoes: texto livre
export function analisar({ itens = [], medicamentos = "", alergias = "", condicoes = "", idade = null } = {}) {
  const l = itens.filter(i => String(i?.nome || "").trim()).map(i => { const t = semAc(i.nome); return { ...i, tem: Object.keys(S).filter(k => S[k][1].test(t)) }; });
  const tem = new Set(l.flatMap(i => i.tem)), med = semAc(medicamentos), cond = semAc(condicoes + " " + alergias), out = [];
  const add = (nivel, titulo, texto) => { if (!out.some(x => x.titulo === titulo && x.texto === texto)) out.push({ nivel, titulo, texto }); };
  for (const [sup, meds, nivel, texto] of R_MED) for (const s of sup) if (tem.has(s)) for (const m of meds) { const a = med.match(M[m][1]); if (a) add(nivel, `${S[s][0]} e ${M[m][0]}`, texto); }
  for (const [sup, cs, nivel, texto] of R_COND) for (const s of sup) if (tem.has(s)) for (const c of cs) if (C[c][1].test(cond)) add(nivel, `${S[s][0]} e ${C[c][0]}`, texto);
  for (const [a, b, nivel, texto] of R_SUP) if (tem.has(a) && tem.has(b)) add(nivel, `${S[a][0]} e ${S[b][0]}`, texto);
  const al = semAc(alergias);
  for (const [nome, re, sup] of A) if (re.test(al)) for (const s of sup) if (tem.has(s)) add("alta", `${S[s][0]} e alergia a ${nome}`, "Há alergia ou intolerância registrada. Confira a origem e o rótulo do produto.");
  for (const k of Object.keys(UL)) {
    if (!tem.has(k)) continue;
    let total = 0, n = 0; for (const i of l) if (i.tem.includes(k)) { const d = doseDiaria(k, i, i.tem.length === 1); if (d != null) { total += d; n++; } }
    const [padrao, un, obs] = UL[k], lim = k === "calcio" && idade > 50 ? 2000 : padrao;
    if (n && total > lim * 1.001) add("alta", `${S[k][0]}: ${numBR(total)} ${un} por dia`, `Acima do limite superior para adultos (${numBR(lim)} ${un}${obs ? ", " + obs : ""}). Confira a dose${/elemento/.test(obs || "") ? " (se for a do sal, converta para o elemento)" : ""} e registre a justificativa se for intencional.`);
  }
  if (idade != null && idade < 19 && l.length) add("media", "Paciente com menos de 19 anos", "Os limites usados aqui são de adulto. Confira os limites da faixa etária.");
  return out.sort((a, b) => (a.nivel === "alta" ? 0 : 1) - (b.nivel === "alta" ? 0 : 1));
}
