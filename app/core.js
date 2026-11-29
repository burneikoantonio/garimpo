/* Achei — regras compartilhadas entre o app (navegador) e o robô de alertas (nuvem).
   Usa as variáveis globais S (preferências) e DATA (catálogo) definidas por quem carrega o arquivo. */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const median = arr => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/* ---------- Categorias e tamanhos ---------- */
const EXCLUIR = /feminin|\bwomen|\bwoman\b|\bwmns\b|\bmeias?\b|\bsocks?\b|\bbody\b|vestido|dress|\bsaia\b|skirt|baby tee|sufbab|gift|adesivo|sticker|bolsa|\bbags?\b|mochila|backpack|chaveiro|keychain|porta-moeda|cueca|boxer|\bbriefs\b|\btrunks?\b|underwear|\bslip\b(?!.?on)|sunga|soquete|mei[aã]o|calcet[ií]n|\bpares\b(?!.*t[eê]nis)|pijama|samba.can[cç][aã]o|caneca|poster|isqueiro|tableware|home decor|\bbooks?\b|magazine|textile|high times|gloves|scarves|wallet|cardholder|\bkids?\b|infantil|junior|\bjr\b|baby ?look|cropped|legging|suti[aã]|calcinha|biqu[ií]ni|t[uú]nica|macac[aã]o|blusa (de al[cç]a|seda)|drapead|corset|\bgirls?\b|top fitness|regata curta|frete motoboy|miniatura/;
// peças com tema político (pedido do usuário): ficam fora em qualquer marca
const POLITICA = /\blula\b|bolsonaro|\bmarx\b|\bche\b|guevara|mais um silva|brasil [eé] dos brasileiros|angela davis|malcol?m x|rosa parks|\bpresidente\b|elei[cç][aã]o|\bfaz o l\b/;
// tags e endereço também denunciam peça feminina ou infantil ("all-feminino" sem masculino; URL "-feminino-" nas lojas VTEX)
const FEM_TAG = /femin|women|mulher|\bkids?\b|infantil|sufbab/, OCULTO = /esconder-busca-site|excluirfeed|collection-only/, MASC_TAG = /masculin|\bmen\b|unissex|unisex/;
const KINDS = [
  ['tenis', /t[eê]nis|sneaker|footwear|sapato|\bbota|derby|loafer|mocassim|chinelo|\bslide/],
  ['bone', /(?<!- )\bbon[eé]s?(?![a-z])(?!\s*(white|wash|color|cor))|touca|\bhats?\b|\bcaps?\b|gorro|beanie|chap[eé]u|bucket|6-panel|dad ?hat|viseira/],
  ['acessorio', /\bmeias?\b|socks?\b|cinto|belt|carteira|wallet|acess[oó]r|[oó]culos|colar|corrente|pulseira|anel\b/],
  ['calca', /cal[cç]a|pants|jeans|trouser|jogger/],
  ['bermuda', /short|bermuda/],
  ['jaqueta', /jaqueta|jacket|coat|casaco|corta.?vento|blazer|colete|parka|windbreaker/],
  ['moletom', /moletom|hoodie|crewneck|sweat|su[eé]ter|sweater|tricot|cardigan|fleece|knit/],
  ['camiseta', /camiseta|t-shirt|\btees?\b|regata|tank/],
  ['camisa', /camisa|shirt|polo/],
];
const KIND_LABEL = { tenis: 'Tênis', bone: 'Bonés', acessorio: 'Acessórios', calca: 'Calças', bermuda: 'Bermudas', jaqueta: 'Jaquetas', moletom: 'Moletons', camiseta: 'Camisetas', camisa: 'Camisas', outro: 'Outros' };
function classify(p) {
  const main = `${p.tipo} ${p.titulo}`.toLowerCase();
  if (EXCLUIR.test(main) || POLITICA.test(main)) return null;
  const tags = (p.tags || []).join(' ').toLowerCase();
  if (OCULTO.test(tags) || (FEM_TAG.test(tags) && !MASC_TAG.test(tags))) return null;
  const slug = (p.url || '').toLowerCase().replace(/^https?:\/\/[^/]+/, '').replace(/[-_/?=]+/g, ' ');
  if (/\b(feminino|feminina|women|wmns|cropped|infantil|kids)\b/.test(slug)) return null;
  for (const [k, re] of KINDS) if (re.test(main)) return k;
  for (const [k, re] of KINDS) if (re.test(tags)) return k;
  return 'outro';
}
const groupOf = k => k === 'tenis' ? 'shoe' : (k === 'calca' || k === 'bermuda') ? 'bottom' : (k === 'bone' || k === 'acessorio') ? 'one' : 'top';
const catOf = k => k === 'tenis' ? 'Tênis' : (k === 'bone' || k === 'acessorio') ? 'Acessórios' : 'Roupas';
const TOP_EQ = { PP: ['PP', 'XS'], P: ['P', 'S'], M: ['M'], G: ['G', 'L'], GG: ['GG', 'XG', 'XL', '2G'], XGG: ['XGG', '2XG', 'XXL', '2XL', '3G'] };
const BOTTOM_EQ = { 36: ['36', '26', 'PP', 'XS'], 38: ['38', '28', 'P', 'S'], 40: ['40', '30', 'M'], 42: ['42', '32', 'G', 'L'], 44: ['44', '34', 'GG', 'XL', 'XG'], 46: ['46', '36', 'XGG', 'XXL', '2XL'] };
const tokens = t => t.toUpperCase().split(/[^0-9A-Z.]+/).filter(Boolean);
function fits(variantTitle, group) {
  if (group === 'one' || variantTitle === 'Default Title') return true;
  // cada categoria aceita vários tamanhos (ex.: tênis 41, 42 e 43)
  const lista = v => (Array.isArray(v) ? v : [v]).map(String);
  const want = group === 'top' ? lista(S.sizes.top).flatMap(s => TOP_EQ[s] || [])
    : group === 'bottom' ? lista(S.sizes.bottom).flatMap(s => BOTTOM_EQ[s] || [])
    : lista(S.sizes.shoe);
  const tk = tokens(variantTitle);
  return (want || []).some(w => tk.includes(w));
}
const sizeLabel = t => t === 'Default Title' ? 'Único' : t.split(/\s*[|/]\s*/)[0];

/* ---------- Importados: custo total em reais ---------- */
// Valores de referência (nov/2026). Compra em site estrangeiro fora do Remessa Conforme:
// imposto de importação 60% sobre produto + frete, ICMS 17% "por dentro", IOF 3,5% no cartão.
const TAXAS = { iof: 0.035, ii: 0.60, icms: 0.17 };
function custoImportado(intl, preco) {
  const taxa = DATA.cambio?.[intl.moeda]; if (!taxa) return null;
  const produto = preco * taxa, frete = intl.frete * taxa;
  const iof = (produto + frete) * TAXAS.iof;
  const ii = (produto + frete) * TAXAS.ii;
  const icms = (produto + frete + ii) / (1 - TAXAS.icms) - (produto + frete + ii);
  return { moeda: intl.moeda, preco, taxa, produto, frete, iof, ii, icms, total: Math.round(produto + frete + iof + ii + icms) };
}

/* ---------- Monta o catálogo ---------- */
// cats: [{ m: marca de marcas.json, c: arquivo de catálogo }]
// regras de cada loja lidas do site pelo robô (data/lojas-info.json): % no Pix e frete grátis
let LOJAS_INFO = {};
function buildData(idx, cats, hist, cambio, lojasInfo) {
  LOJAS_INFO = lojasInfo || {};
  // o mesmo produto (mesma referência) em lojas diferentes vira um item só, com várias ofertas
  const porChave = new Map();
  for (const x of cats) {
    if (!x) continue;
    for (const p of x.c.produtos) {
      const kind = classify(p); if (!kind) continue;
      const oferta = { key: x.c.site + ':' + p.id, loja: x.c.loja || x.c.marca, url: p.url, variantes: p.variantes, intl: x.c.intl || null };
      const chave = p.ref ? `ref:${x.m.nome}:${p.ref}` : oferta.key;
      const atual = porChave.get(chave);
      if (atual) { atual.ofertas.push(oferta); continue; }
      porChave.set(chave, {
        key: chave, marca: x.m.nome, relacao: x.m.relacao, titulo: p.titulo, imagens: p.imagens || [],
        kind, group: groupOf(kind), cat: catOf(kind), publicado: p.publicado, ofertas: [oferta],
      });
    }
  }
  const produtos = [...porChave.values()];
  // mediana de preço por tipo de peça (para comparar com peças parecidas)
  const byKind = {};
  // preço justo: por quanto esse tipo de peça está saindo hoje na própria marca (mediana, já com as promoções)
  const byMarcaKind = {};
  for (const p of produtos) {
    const a = p.ofertas.filter(o => !o.intl).flatMap(o => o.variantes).filter(v => v.a); if (!a.length) continue;
    (byKind[p.kind] ||= []).push(Math.min(...a.map(v => v.p)));
    (byMarcaKind[p.marca + "|" + p.kind] ||= []).push(Math.min(...a.map(v => v.p)));
  }
  const justos = Object.fromEntries(Object.entries(byMarcaKind).filter(([, v]) => v.length >= 4).map(([k, v]) => [k, { preco: median(v), n: v.length }]));
  return { marcas: idx.marcas, atualizado: idx.atualizado, produtos, hist, cambio, lojasInfo: LOJAS_INFO, justos, medianas: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, median(v)])) };
}

/* ---------- Avaliação (Nota de Oferta) ---------- */
// histórico do produto: menor preço do dia entre todas as lojas
function productHist(p) {
  const dias = {};
  for (const o of p.ofertas) for (const [d, v] of Object.entries(DATA.hist[o.key] || {})) dias[d] = Math.min(dias[d] ?? Infinity, v);
  return Object.entries(dias).sort(([a], [b]) => a.localeCompare(b));
}

function evaluate(p) {
  if (!p || !Array.isArray(p.ofertas)) return { ok: false, avail: [], lojas: [], hist: [], allVars: [], mine: [] };   // peça que sumiu do catálogo (ex.: curtida antiga)
  const allVars = p.ofertas.flatMap(o => o.variantes);
  const avail = allVars.filter(v => v.a);
  const mine = avail.filter(v => fits(v.t, p.group));
  // melhor preço de cada loja (no seu tamanho, se o filtro estiver ligado)
  let lojas = p.ofertas.map(o => {
    if (o.intl && !S.showIntl) return null;
    const vs = o.variantes.filter(v => v.a && v.p >= 10 && (!S.onlyMySize || fits(v.t, p.group))); // abaixo de R$ 10 são brindes ou itens de teste das lojas
    if (!vs.length) return null;
    const best = vs.reduce((a, b) => (b.p < a.p ? b : a));
    const c = Math.max(0, ...vs.filter(v => v.p === best.p).map(v => v.c));
    if (o.intl) {
      const custo = custoImportado(o.intl, best.p); if (!custo) return null;
      return { loja: o.loja, url: o.url, price: custo.total, de: c > best.p ? custoImportado(o.intl, c).total : null, intl: o.intl, custo };
    }
    // Pix: preço que a loja informa por tamanho; se não informa, a regra do site (ex.: 5% no Pix)
    const info = LOJAS_INFO[o.loja] || {};
    const pix = best.x && best.x < best.p ? best.x : info.pix ? Math.round(best.p * (1 - info.pix / 100) * 100) / 100 : null;
    return { loja: o.loja, url: o.url, price: best.p, de: c > best.p ? c : null, pix, freteGratis: info.freteGratis ?? null, freteObs: info.freteObs || null };
  }).filter(Boolean);
  // importado só fica se for pelo menos minSave% mais barato que a melhor loja do Brasil
  const brMin = Math.min(...lojas.filter(l => !l.intl).map(l => l.price));
  let intlDescartado = null;
  if (isFinite(brMin)) lojas = lojas.filter(l => {
    if (!l.intl || l.price <= brMin * (1 - S.minSave / 100)) return true;
    intlDescartado = l; return false;
  });
  lojas.sort((a, b) => a.price - b.price);
  if (!lojas.length) return { ok: false, mySize: mine.length > 0, avail };
  const { price, de } = lojas[0];
  const off = de ? 1 - price / de : 0;
  const med = DATA.medianas[p.kind] || price;
  const h = productHist(p);
  const prev = h.slice(0, -1).map(([, v]) => v);
  const temHist = prev.length > 0;
  const outras = lojas.slice(1).map(l => l.price);
  const parts = {
    desconto: clamp(off * 100, 0, 45),
    parecidas: clamp(10 + ((med - price) / med) * 50, 0, 30),
    historico: temHist ? (price <= Math.min(...prev) ? 15 : price < Math.min(...prev) * 1.05 ? 7 : 0) : 0,
    lojas: outras.length ? clamp(10 + ((median(outras) - price) / median(outras)) * 150, 0, 25) : 0,
  };
  const max = 75 + (temHist ? 15 : 0) + (outras.length ? 25 : 0);
  const score = Math.round(((parts.desconto + parts.parecidas + parts.historico + parts.lojas) / max) * 100);
  const baixou = temHist && price < prev[prev.length - 1];
  const novo = p.publicado && (Date.now() - new Date(p.publicado)) < 21 * 864e5;
  // preço justo: compara com o preço típico (hoje) desse tipo de peça na mesma marca
  const ref = DATA.justos?.[p.marca + "|" + p.kind];
  const justo = ref ? { preco: ref.preco, n: ref.n, dif: price / ref.preco - 1, nivel: price <= ref.preco * 0.75 ? "abaixo" : price >= ref.preco * 1.25 ? "acima" : "media" } : null;
  return { ok: true, price, de, off, med, parts, score, max, temHist, hist: h, baixou, novo, lojas, justo, intl: !!lojas[0].intl, intlDescartado, mySize: mine.length > 0, avail, mine, allVars };
}

/* ---------- Alertas para o celular (usado pelo robô na nuvem) ---------- */
// cfg: config.json · enviados: { "chave|preço": "AAAA-MM-DD" } · agora: Date
function gerarAlertas(cfg, enviados, agora) {
  const seguidas = new Set(cfg.marcas);
  const ativas = new Set(DATA.marcas.filter(m => seguidas.has(m.nome) || (cfg.incluirSugeridas && m.relacao === 'sugerida' && !(cfg.dispensadas || []).includes(m.nome))).map(m => m.nome));
  const alertas = [], candidatos = [];
  for (const p of DATA.produtos) {
    if (!ativas.has(p.marca)) continue;
    const e = evaluate(p); if (!e.ok) continue;
    candidatos.push({ p, e });
    const chave = `${p.key}|${e.price}`;
    if (enviados[chave]) continue;
    const anterior = e.hist.length > 1 ? e.hist[e.hist.length - 2][1] : null;
    if (e.baixou && e.score >= cfg.notaMin) alertas.push({ tipo: 'baixou', chave, p, e, anterior });
    else if (e.novo && seguidas.has(p.marca) && agora - new Date(p.publicado) < 36 * 3600e3) alertas.push({ tipo: 'novo', chave, p, e });
  }
  alertas.sort((a, b) => b.e.score - a.e.score);
  // resumo: a melhor oferta de cada marca, até 5
  const vistas = new Set();
  const resumo = candidatos.filter(x => x.e.off > 0).sort((a, b) => b.e.score - a.e.score)
    .filter(x => !vistas.has(x.p.marca) && vistas.add(x.p.marca)).slice(0, 5);
  return { alertas, resumo };
}

// Top da semana: as 10 melhores notas com desconto das marcas ativas (no máximo 2 por marca). Usado pelo robô e pelo app.
// Cresce até 15 ou 20 só se as peças a mais também forem excelentes (nota 90+ e 30%+ de desconto).
// fora: chaves de peças marcadas como "Não curti" (ficam fora e a próxima entra no lugar)
function top10(ativas, cat, fora) {
  const ordem = (a, b) => b.e.score - a.e.score || b.e.off - a.e.off;
  const cands = DATA.produtos.filter(p => ativas.has(p.marca) && (!cat || p.cat === cat) && !(fora && fora.has(p.key))).map(p => ({ p, e: evaluate(p) }))
    .filter(x => x.e.ok && x.e.off > 0).sort(ordem);
  // até 2 por marca; se não der 10 (poucas marcas, como em tênis), completa com as próximas melhores das mesmas marcas
  const porMarca = {};
  let todos = cands.filter(x => (porMarca[x.p.marca] = (porMarca[x.p.marca] || 0) + 1) <= 2);
  if (todos.length < 20) { const ja = new Set(todos.map(x => x.p.key)); todos = [...todos, ...cands.filter(x => !ja.has(x.p.key))]; }   // as extras ficam depois, sem passar na frente da variedade
  // passa de 10 só com peças excelentes (nota 90+ e 30%+ de desconto), até 20
  const extra = todos.slice(10).filter(x => x.e.score >= 90 && x.e.off >= 0.3).slice(0, 10);
  return [...todos.slice(0, 10), ...extra];
}
// Top separado: Tênis, Roupas e Acessórios, cada um com 10 (até 15 ou 20 se houver mais ofertas excelentes)
const TOP_CATS = [['Tênis', 'tenis'], ['Roupas', 'roupas'], ['Acessórios', 'acessorios']];
function topPorCategoria(ativas, fora) {
  const tops = TOP_CATS.map(([cat, slug]) => ({ cat, slug, lista: top10(ativas, cat, fora) }));
  if (!fora || !fora.size) return tops;
  // tirou peças e acabaram as da mesma categoria: completa com as melhores de outra categoria
  const usados = new Set([...fora, ...tops.flatMap(t => t.lista.map(x => x.p.key))]);
  const reserva = top10(ativas, null, usados);
  for (const t of tops) {
    const alvo = top10(ativas, t.cat).length;
    while (t.lista.length < alvo && reserva.length) t.lista.push({ ...reserva.shift(), outra: true });
  }
  return tops;
}
// "Não curti" esconde o grupo inteiro de peças iguais:
//   roupas e acessórios → mesma marca + mesmo tipo (ex.: todas as toucas da BLCK Brasil)
//   tênis → mesma marca + mesmo modelo (ex.: todas as cores do Campus 00s), não todos os tênis da marca
const SUBTIPOS = [['touca', /touca|gorro|beanie/, 'Toucas'], ['bucket', /bucket/, 'Buckets'], ['bone', /bon[eé]|\bcaps?\b|snapback|trucker|dad ?hat|aba (curva|reta)/, 'Bonés'],
  ['regata', /regata|tank/, 'Regatas'], ['polo', /\bpolo\b/, 'Polos'], ['camiseta', /camiseta|t-shirt|\btees?\b|baby ?look/, 'Camisetas'], ['camisa', /camisa|\bshirt\b|overshirt/, 'Camisas'],
  ['moletom', /moletom|hoodie|sweat|crewneck|blus[aã]o|su[eé]ter|tricot|knit|cardigan/, 'Moletons'], ['jaqueta', /jaqueta|jacket|corta.?vento|parka|windbreaker|colete|anorak|puffer/, 'Jaquetas'],
  ['calca', /cal[cç]a|pants|jeans|jogger|trouser/, 'Calças'], ['bermuda', /bermuda|short/, 'Bermudas'], ['meia', /\bmeias?\b|socks?/, 'Meias'],
  ['chinelo', /chinelo|slide|papete|sand[aá]lia/, 'Chinelos e slides']];
const PALAVRAS_TENIS = /^(t[eê]nis|tenis|sneakers?|masculino|unissex|feminino|low|mid|high|og|retro|sp|se|x)$/;
function grupoDe(p) {
  const t = (p.titulo || '').toLowerCase();
  if (p.kind === 'tenis') {
    const marca = new Set(p.marca.toLowerCase().split(/\s+/));
    const ws = t.normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(w => w && !PALAVRAS_TENIS.test(w) && !marca.has(w) && w !== 'adidas' && w !== 'nike' && w !== 'air');
    return ws.length ? `${p.marca}|tenis|${ws.slice(0, 2).join(' ')}` : null;
  }
  const s = SUBTIPOS.find(([, re]) => re.test(t));
  return `${p.marca}|${s ? s[0] : p.kind}`;
}
function rotuloGrupo(g) {
  const [marca, tipo, modelo] = g.split('|');
  if (tipo === '*') return `Tudo da ${marca}`;
  if (tipo === 'tenis') return `Tênis ${modelo} da ${marca}`;
  const s = SUBTIPOS.find(x => x[0] === tipo);
  return `${s ? s[2] : (KIND_LABEL[tipo] || tipo)} da ${marca}`;
}
if (typeof module !== 'undefined') module.exports = { grupoDe, rotuloGrupo, top10, topPorCategoria, buildData, evaluate, productHist, gerarAlertas, fits, classify, custoImportado, KIND_LABEL };
