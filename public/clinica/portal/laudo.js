// CORPUS CONNECT · Leitura de laudos de exames (PDF ou foto)
// Tudo acontece no navegador do profissional: o texto do PDF é lido com pdf.js e as fotos passam por OCR
// com Tesseract.js, ambos servidos pelo próprio site (/clinica/vendor). Nenhum dado do laudo vai para terceiros.
// O resultado é só uma sugestão de preenchimento: o profissional confere e edita tudo antes de salvar.

const VENDOR = "/clinica/vendor";

// ---------------------------------------------------------------- catálogo de exames reconhecidos
// [nome usado na ficha, unidade usual, padrão no início da linha (minúsculas, sem acento)]
// A ordem importa: os mais específicos vêm antes (ex.: "hemoglobina glicada" antes de "hemoglobina").
const CAT = [
  ["-", "", /^(glicose|glicemia) media( estimada)?/],
  ["Glicemia pós-prandial", "mg/dL", /^(glicose|glicemia) (pos|apos)[ -]?(prandial|sobrecarga)/],
  ["Hemoglobina glicada (HbA1c)", "%", /^(hemoglobina glica[ds]a|hemoglobina glicosilada|glico[- ]?hemoglobina|hb ?a1c|a1c\b)/],
  ["Glicemia de jejum", "mg/dL", /^(glicemia|glicose)\b/],
  ["Insulina de jejum", "µUI/mL", /^insulina\b/],
  ["HOMA-IR", "", /^(indice )?homa[- ]?ir\b/],
  ["HOMA-beta", "", /^(indice )?homa[- ]?(beta|b)\b/],
  ["Colesterol não-HDL", "mg/dL", /^(colesterol )?nao[- ]?hdl/],
  ["HDL", "mg/dL", /^(colesterol |col\.? )?hdl\b|^hdl[- ]?colesterol/],
  ["VLDL", "mg/dL", /^(colesterol |col\.? )?vldl\b|^vldl[- ]?colesterol/],
  ["LDL", "mg/dL", /^(colesterol |col\.? )?ldl\b|^ldl[- ]?colesterol/],
  ["Colesterol total", "mg/dL", /^colesterol\b(?! *(hdl|ldl|vldl|nao|-))( total)?/],
  ["Triglicerídeos", "mg/dL", /^triglicer/],
  ["TGO (AST)", "U/L", /^(tgo\b|ast\b|aspartato amino|transaminase (glutamico[- ])?oxal)/],
  ["TGP (ALT)", "U/L", /^(tgp\b|alt\b|alanina amino|transaminase (glutamico[- ])?piruv)/],
  ["Gama-GT", "U/L", /^(gama|gamma|y)[- ]?(gt\b|glutamil)|^ggt\b/],
  ["Fosfatase alcalina", "U/L", /^fosfatase alcalina/],
  ["Bilirrubina total", "mg/dL", /^bilirrubina total/],
  ["Albumina", "g/dL", /^albumina\b/],
  ["Proteínas totais", "g/dL", /^proteinas totais/],
  ["TFG estimada", "mL/min/1,73m²", /^(taxa de filtracao|tfg\b|filtracao glomerular|egfr\b|ritmo de filtracao)/],
  ["Creatinina", "mg/dL", /^creatinina\b/],
  ["Ureia", "mg/dL", /^ureia\b/],
  ["Ácido úrico", "mg/dL", /^acido urico/],
  ["Anti-TPO", "UI/mL", /^anti[- ]?tpo|^anticorpos? anti[- ]?(tireoperoxidase|peroxidase)/],
  ["TSH", "µUI/mL", /^(tsh\b|hormonio (tireo|tiro)estimulante|tireotrofina)/],
  ["T4 livre", "ng/dL", /^(t4 livre|t4l\b|tiroxina livre)/],
  ["T4 total", "µg/dL", /^(t4 total|t4\b|tiroxina)/],
  ["T3 livre", "pg/mL", /^(t3 livre|t3l\b)/],
  ["T3 total", "ng/dL", /^(t3 total|t3\b|triiodotironina)/],
  ["Vitamina D (25-OH)", "ng/mL", /^(vitamina d\b|vit\.? d\b|25[- ]?(oh|hidroxi)|25 hidroxivitamina)/],
  ["Vitamina B12", "pg/mL", /^(vitamina b ?12|vit\.? b ?12|cobalamina|cianocobalamina)/],
  ["Ácido fólico", "ng/mL", /^(acido folico|folato)/],
  ["Vitamina A", "µg/dL", /^(vitamina a\b|retinol)/],
  ["Zinco", "µg/dL", /^zinco\b/],
  ["Magnésio", "mg/dL", /^magnesio\b/],
  ["Cálcio iônico", "mmol/L", /^calcio ionico/],
  ["Cálcio", "mg/dL", /^calcio\b/],
  ["Fósforo", "mg/dL", /^fosforo\b/],
  ["Sódio", "mEq/L", /^sodio\b/],
  ["Potássio", "mEq/L", /^potassio\b/],
  ["Ferritina", "ng/mL", /^ferritina\b/],
  ["Índice de saturação da transferrina", "%", /^(indice de )?satura(cao|ção) (da )?transferrina|^ist\b/],
  ["Transferrina", "mg/dL", /^transferrina\b/],
  ["Ferro sérico", "µg/dL", /^ferro\b(?! *(capacidade|ligacao))/],
  ["PCR ultrassensível", "mg/L", /^(proteina c[- ]reativa|pcr\b)/],
  ["Homocisteína", "µmol/L", /^homociste/],
  ["Testosterona livre", "ng/dL", /^testosterona livre/],
  ["Testosterona total", "ng/dL", /^testosterona\b/],
  ["Estradiol", "pg/mL", /^estradiol\b/],
  ["Progesterona", "ng/mL", /^progesterona\b/],
  ["Prolactina", "ng/mL", /^prolactina\b/],
  ["Cortisol", "µg/dL", /^cortisol\b/],
  ["FSH", "mUI/mL", /^(fsh\b|hormonio foliculo)/],
  ["LH", "mUI/mL", /^(lh\b|hormonio luteinizante)/],
  ["DHEA-S", "µg/dL", /^(dhea[- ]?s\b|sulfato de dehidro)/],
  ["SHBG", "nmol/L", /^(shbg\b|globulina ligadora)/],
  ["HCM", "pg", /^(hcm\b|hemoglobina corpuscular media)/],
  ["CHCM", "g/dL", /^(chcm\b|concentracao (de )?hemoglobina corpuscular)/],
  ["VCM", "fL", /^(vcm\b|volume corpuscular)/],
  ["RDW", "%", /^rdw\b/],
  ["Hemoglobina", "g/dL", /^hemoglobina\b/],
  ["Hemácias", "milhões/mm³", /^(hemacias|eritrocitos|globulos vermelhos)\b/],
  ["Hematócrito", "%", /^hematocrito\b/],
  ["Leucócitos", "/mm³", /^(leucocitos|globulos brancos)\b/],
  ["Neutrófilos", "%", /^(neutrofilos|segmentados)\b/],
  ["Linfócitos", "%", /^linfocitos\b/],
  ["Monócitos", "%", /^monocitos\b/],
  ["Eosinófilos", "%", /^eosinofilos\b/],
  ["Basófilos", "%", /^basofilos\b/],
  ["Plaquetas", "/mm³", /^plaquetas\b/]
];

// unidades aceitas logo depois do resultado (texto já sem acento e em minúsculas, mas mantendo µ)
const UNID = /^(milh(oes|ões)\/(mm3|mm³|µl|ul)|mil\/(mm3|mm³|µl|ul)|ml\/min(\/1[,.]73 ?m[2²])?|mg\/dl|g\/dl|mg\/l|g\/l|µg\/dl|ug\/dl|mcg\/dl|µg\/l|ug\/l|ng\/ml|ng\/dl|pg\/ml|pg\/dl|µui\/ml|uui\/ml|mui\/ml|mui\/l|ui\/ml|ui\/l|u\/l|meq\/l|mmol\/l|µmol\/l|umol\/l|nmol\/l|pmol\/l|\/mm3|\/mm³|\/µl|\/ul|fl\b|pg\b|%)/;
const UNID_BONITA = { "ug/dl": "µg/dL", "mcg/dl": "µg/dL", "µg/dl": "µg/dL", "ug/l": "µg/L", "µg/l": "µg/L", "uui/ml": "µUI/mL", "µui/ml": "µUI/mL", "umol/l": "µmol/L", "µmol/l": "µmol/L", "/mm3": "/mm³", "/ul": "/µL", fl: "fL", "ml/min": "mL/min/1,73m²", "mil/ul": "mil/µL", "mil/µl": "mil/µL", "milhoes/ul": "milhões/µL", "milhoes/µl": "milhões/µL" };
function unidadeBonita(u) {
  const k = u.toLowerCase().replace(/\s+/g, "");
  if (UNID_BONITA[k]) return UNID_BONITA[k];
  return k.replace(/dl$/, "dL").replace(/ml$/, "mL").replace(/(^|\/)l$/, "$1L").replace(/mmol\/L|nmol\/L|pmol\/L/, m => m).replace(/^ui/, "UI").replace(/\/ui/, "/UI").replace(/mui/, "mUI").replace(/^u\/L$/, "U/L").replace(/meq/, "mEq").replace(/mm3/, "mm³").replace(/milhoes/, "milhões").replace(/1[,.]73m2/, "1,73m²");
}

// ---------------------------------------------------------------- utilidades de texto
const semAc = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// normaliza uma linha para comparação: minúsculas, sem acentos, sem pontilhados de preenchimento
function chave(l) {
  return semAc(l).toLowerCase().replace(/[µμ]/g, "µ")
    .replace(/[.\-_:;'`|\[\]{}il1]{4,}/g, m => m.replace(/1/g, "").length >= 2 && /[.\[\]_|:;]{2}/.test(m) ? " " : m) // pontilhado lido pelo OCR
    .replace(/\.{2,}|_{2,}|…+/g, " ").replace(/\s+/g, " ").replace(/^[\s\-–•*·>|:]+/, "").trim();
}
// número no padrão brasileiro -> "1234.5" (texto, como os campos da ficha guardam)
export function numero(s) {
  let t = String(s).trim().replace(/\s/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) ? String(n) : "";
}
const NUM = "(\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)";
const RE_NUM = new RegExp(`(?<![\\d.,/])${NUM}(?![\\d/])`, "g");
const COMPARA = /(<|>|≤|≥|inferior|superior|menor|maior|acima|abaixo|\bate\b|\bde\b|igual)\s*(a|que|de|ou igual a)?\s*$/;
// partes que trazem números mas não são resultado nem referência
function limpar(t) {
  return t.replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, " ").replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, " ")
    .replace(/\(?\s*(de |entre |acima de |maior que |>|<|ate )?\d+\s*(a|-|e)?\s*(\d+\s*)?(anos|meses|dias|semanas)\b\)?/g, " ")
    .replace(/1[,.]73 ?m[2²]/g, "1_73m2").replace(/x ?10 ?\^? ?[3³] ?\/?/g, " mil/").replace(/x ?10 ?\^? ?[6⁶] ?\/?/g, " milhoes/").replace(/(mil|milhoes)\/ ?(µl|ul|mm3|mm³|l)\b/g, "$1/$2");
}
const LINHA_REF = /(refer|\bvr\b|v\.r\.|desejavel|otimo|limitrofe|normal\b|intervalo|adultos?:|homens?:|mulheres?:|criancas?:|risco|deficien|insuficien|suficien)/;
const LINHA_IGNORAR = /(metodo|material|coleta|colhid|liberad|assinad|\bcrm\b|\bcrf\b|\bcrbm\b|responsavel|pagina|\bpag\b|protocolo|pedido|atendimento|nascimento|telefone|endereco|convenio|medico|amostra|cadastro|kit|equipamento)/;

function faixa(t) {
  const n = `(?<![\\d.,])${NUM}`;
  const conector = "\\s*(?:[a-zµ/%³²]+\\s*)?(?:a|ate|até|-|–|—|e)\\s*";
  const pads = [
    [new RegExp(`${n}${conector}${NUM}`), m => ({ min: m[1], max: m[2] })],
    [new RegExp(`(?:inferior a|menor que|menor ou igual a|abaixo de|\\bate\\b|<=|=<|≤|<)\\s*${NUM}`), m => ({ max: m[1] })],
    [new RegExp(`(?:superior a|maior que|maior ou igual a|acima de|>=|=>|≥|>)\\s*${NUM}`), m => ({ min: m[1] })]
  ];
  let melhor = null;
  for (const [re, f] of pads) { const m = re.exec(t); if (m && (!melhor || m.index < melhor.i)) melhor = { i: m.index, r: f(m), txt: m[0] }; }
  if (!melhor) return null;
  const r = { min: melhor.r.min != null ? numero(melhor.r.min) : "", max: melhor.r.max != null ? numero(melhor.r.max) : "", texto: melhor.txt.trim() };
  if (r.min !== "" && r.max !== "" && Number(r.min) > Number(r.max)) return null;
  return r;
}

// procura o resultado numa linha (texto já limpo). Devolve { valor, unidade, resto } ou null.
function resultadoEm(t) {
  RE_NUM.lastIndex = 0; let m;
  while ((m = RE_NUM.exec(t))) {
    const antes = t.slice(Math.max(0, m.index - 22), m.index);
    if (COMPARA.test(antes) || /refer|vr:?\s*$/.test(antes)) continue;
    const depois = t.slice(m.index + m[0].length);
    if (/^\s*(a|ate|-|–)\s*\d/.test(depois)) continue; // é uma faixa, não um resultado
    const u = UNID.exec(depois.trimStart());
    return { valor: numero(m[1]), unidade: u ? unidadeBonita(u[0]) : "", resto: u ? depois.trimStart().slice(u[0].length) : depois };
  }
  return null;
}

// ---------------------------------------------------------------- interpretação do texto do laudo
export function interpretar(linhasOriginais) {
  const linhas = linhasOriginais.map(l => String(l || "").replace(/\u00a0/g, " ").trim()).filter(Boolean);
  const k = linhas.map(chave);
  const marcas = [];
  k.forEach((t, i) => {
    for (const [nome, un, re] of CAT) { const m = re.exec(t); if (m) { marcas.push({ i, nome, un, fim: m[0].length }); return; } }
  });
  const itens = [], vistos = new Map();
  const ign = new Set(marcas.filter(m => m.nome === "-").map(m => m.i));
  const validas = marcas.filter(m => m.nome !== "-");
  validas.forEach((mk, j) => {
    const ate = Math.min(j + 1 < validas.length ? validas[j + 1].i : k.length, mk.i + 9);
    const bloco = [];
    for (let i = mk.i; i < ate; i++) if (!ign.has(i)) bloco.push({ t: limpar(i === mk.i ? k[i].slice(mk.fim) : k[i]), primeira: i === mk.i, original: linhas[i] });
    let res = null, iRes = -1;
    // 1) linha com a palavra "resultado"
    bloco.some((b, i) => { const p = b.t.search(/resultado/); if (p < 0) return false; const r = resultadoEm(b.t.slice(p + 9)); if (r) { res = r; iRes = i; } return Boolean(r); });
    // 2) a própria linha do nome ou uma das linhas logo abaixo que não seja de referência
    if (!res) bloco.slice(0, 5).some((b, i) => {
      if (!b.primeira && (LINHA_REF.test(b.t.split(/\d/)[0]) || LINHA_IGNORAR.test(b.t))) return false;
      const r = resultadoEm(b.primeira ? b.t.split(/refer|\bvr\b|valor(es)? de/)[0] + " " : b.t); if (r) { res = r; iRes = i; } return Boolean(r);
    });
    if (!res || res.valor === "") return;
    // referência: o que vem depois do resultado na mesma linha e as demais linhas do bloco
    const resto = bloco[iRes].primeira ? res.resto + " " + (bloco[iRes].t.match(/(refer|\bvr\b|valor(es)? de).*$/)?.[0] || "") : res.resto;
    const refTxt = [resto, ...bloco.filter((b, i) => i > iRes && !LINHA_IGNORAR.test(b.t)).map(b => b.t)].join(" | ");
    const rf = faixa(refTxt.replace(/1_73m2/g, ""));
    let unidade = res.unidade;
    if (!unidade) { const u = bloco.map(b => { const x = /(?:^|\s)((?:mg|g|µg|ug|ng|pg|mcg)\/(?:dl|ml|l)|(?:µ|u|m)?ui\/(?:ml|l)|u\/l|meq\/l|[mµunp]mol\/l|%)/.exec(b.t); return x && x[1]; }).find(Boolean); unidade = u ? unidadeBonita(u) : mk.un; }
    const it = { exame: mk.nome, valor: res.valor, unidade, min: rf?.min ?? "", max: rf?.max ?? "", referencia: rf?.texto || "", trecho: bloco.map(b => b.original).slice(0, 4).join("\n") };
    if (vistos.has(mk.nome)) return; // fica a primeira ocorrência com valor
    vistos.set(mk.nome, it); itens.push(it);
  });
  // data da coleta
  let coleta = "";
  const todo = linhas.map(semAc).join("\n").toLowerCase();
  const dm = /(colet(a|ado|ada)|colhid[oa]|data d[ae] colet[ae]|recebid[oa])[^\d\n]{0,25}(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(todo);
  if (dm) { let [d, mth, a] = [dm[3], dm[4], dm[5]]; if (a.length === 2) a = "20" + a; const iso = `${a}-${mth.padStart(2, "0")}-${d.padStart(2, "0")}`; if (!Number.isNaN(Date.parse(iso)) && iso <= new Date().toISOString().slice(0, 10)) coleta = iso; }
  return { itens, coleta };
}

// ---------------------------------------------------------------- leitura do arquivo
let pdfjs = null, ocr = null;
async function carregarPdf() {
  if (!pdfjs) { pdfjs = await import(`${VENDOR}/pdfjs/pdf.min.js`); pdfjs.GlobalWorkerOptions.workerSrc = `${VENDOR}/pdfjs/pdf.worker.min.js`; }
  return pdfjs;
}
async function carregarOcr(progresso) {
  if (ocr) return ocr;
  const { default: T } = await import(`${VENDOR}/tesseract/tesseract.esm.min.js`);
  ocr = await T.createWorker("por", 1, {
    workerPath: `${VENDOR}/tesseract/worker.min.js`, corePath: `${VENDOR}/tesseract/core`, langPath: `${VENDOR}/tesseract/lang`, workerBlobURL: false,
    logger: m => { if (m.status === "recognizing text") progresso?.("Lendo o texto da imagem", m.progress); else if (/load|initializ/.test(m.status)) progresso?.("Preparando a leitura (só na primeira vez)", m.progress); }
  });
  return ocr;
}
export async function encerrarOcr() { if (ocr) { const w = ocr; ocr = null; await w.terminate().catch(() => {}); } }

// agrupa os pedaços de texto do PDF em linhas, de cima para baixo
function linhasDoPdf(items) {
  const pecas = items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], s: i.str, w: i.width || 0, h: Math.abs(i.transform[3]) || 10 }));
  pecas.sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas = [];
  for (const p of pecas) {
    const l = linhas.find(x => Math.abs(x.y - p.y) <= Math.max(2, p.h * 0.35));
    if (l) l.p.push(p); else linhas.push({ y: p.y, p: [p] });
  }
  return linhas.sort((a, b) => b.y - a.y).map(l => { l.p.sort((a, b) => a.x - b.x); let t = "", fim = null; for (const p of l.p) { if (fim != null && p.x - fim > 1) t += p.x - fim > p.h * 2 ? "   " : " "; t += p.s; fim = p.x + p.w; } return t.replace(/\s+$/, ""); });
}

// prepara a foto para o OCR: corrige o tamanho e passa para tons de cinza com mais contraste
async function prepararImagem(fonte) {
  const bmp = fonte instanceof Blob ? await createImageBitmap(fonte, { imageOrientation: "from-image" }).catch(async () => {
    const url = URL.createObjectURL(fonte); try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }) : fonte;
  const w0 = bmp.width, h0 = bmp.height, maior = Math.max(w0, h0);
  const esc = maior > 2600 ? 2600 / maior : maior < 1400 ? 1400 / maior : 1;
  const c = document.createElement("canvas"); c.width = Math.round(w0 * esc); c.height = Math.round(h0 * esc);
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bmp, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  for (let i = 0; i < px.length; i += 4) { const y = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; const v = Math.max(0, Math.min(255, (y - 128) * 1.35 + 140)); px[i] = px[i + 1] = px[i + 2] = v; }
  g.putImageData(d, 0, 0);
  bmp.close?.();
  return c;
}

async function ocrDe(canvas, progresso) {
  const w = await carregarOcr(progresso);
  const r = await w.recognize(canvas);
  // trocas comuns do OCR em números: B6,8 -> 86,8 · O,9 -> 0,9 · l2 -> 12
  return String(r.data.text || "").split(/\r?\n/).map(l => l.replace(/(^|[\s:;(])[B](?=\d)/g, "$18").replace(/(^|[\s:;(])[Oo](?=[,.]\d)/g, "$10").replace(/(^|[\s:;(])[lI|](?=\d)/g, "$11"));
}

// devolve { linhas, metodo: "texto" | "ocr", paginas }
export async function lerArquivo(arquivo, progresso = () => {}) {
  const ehPdf = arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name || "");
  if (!ehPdf) {
    if (!/^image\//.test(arquivo.type) || /heic|heif/i.test(arquivo.type)) throw new Error("Formato não suportado. Envie PDF, JPG, PNG ou WEBP (no iPhone, a câmera já envia em JPG).");
    progresso("Preparando a foto", 0);
    const c = await prepararImagem(arquivo);
    return { linhas: await ocrDe(c, progresso), metodo: "ocr", paginas: 1 };
  }
  progresso("Abrindo o PDF", 0);
  const pdf = await (await carregarPdf()).getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const total = Math.min(pdf.numPages, 12), linhas = []; let usouOcr = false;
  for (let n = 1; n <= total; n++) {
    progresso(`Lendo a página ${n} de ${total}`, (n - 1) / total);
    const pg = await pdf.getPage(n);
    const tc = await pg.getTextContent();
    let ls = linhasDoPdf(tc.items);
    if (ls.join("").replace(/\s/g, "").length < 40) { // página escaneada: sem texto, então lê a imagem
      usouOcr = true;
      const vp = pg.getViewport({ scale: Math.min(3, 2200 / pg.getViewport({ scale: 1 }).width) });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      await pg.render({ canvasContext: c.getContext("2d"), viewport: vp, canvas: c }).promise;
      ls = await ocrDe(await prepararImagem(c), (s, p) => progresso(`${s} · página ${n} de ${total}`, (n - 1 + (p || 0)) / total));
    }
    linhas.push(...ls); pg.cleanup();
  }
  await pdf.destroy();
  return { linhas, metodo: usouOcr ? "ocr" : "texto", paginas: total };
}
