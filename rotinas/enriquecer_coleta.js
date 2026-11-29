// Completa TAMANHOS (com estoque) e FOTOS das peças que vieram da lista sem essas informações (Nike, Centauro).
// Abre a página de cada produto (mesmo site, por fetch) e lê o __NEXT_DATA__ (campos "sizes" e "images").
// Uso pelo navegador do app Claude, numa aba do próprio site (ex.: https://www.nike.com.br/):
//   1) cole este arquivo inteiro                                    → "pronto"
//   2) await enrCarregar('nike')   (ou 'centauro')                  → quantas peças para completar (lê os arquivos publicados do app)
//   3) await enrPasso()  várias vezes                               → lê 40 páginas por chamada (8 ao mesmo tempo); pare quando "faltam" = 0
//   4) await enrEnviar()                                            → URL do arquivo no ntfy
//   No Mac: ruby rotinas/enriquecer_merge.rb <arquivo> nike   (ou centauro)
window.ENR = window.ENR || { fila: [], feito: {} };
const ENR_BASE = 'https://burneikoantonio.github.io/garimpo/';
window.enrCarregar = async (prefixo) => {
  const idx = await (await fetch(ENR_BASE + 'data/marcas.json?x=' + Date.now())).json();
  const arqs = [...new Set(idx.marcas.flatMap(m => m.arquivos || []).filter(a => a.startsWith(`extra/${prefixo}-`)))];
  const fila = [];
  for (const a of arqs) {
    const c = await (await fetch(ENR_BASE + a + '?x=' + Date.now())).json();
    // só as que ainda não foram completadas (sem tamanho ou com 1 foto); a loja bloqueia depois de ~45 páginas, então vai aos poucos, todo dia
    for (const p of c.produtos) if (p.variantes[0].t === 'Default Title' || (p.imagens || []).length < 2) fila.push([p.id, p.url]);
  }
  ENR.fila = fila.filter(([id]) => !ENR.feito[id]);
  return [arqs.length + ' arquivos', ENR.fila.length + ' peças para completar'];
};
const enrAchar = (o, campo) => {   // primeiro array "campo" com objetos, procurando em profundidade
  const pilha = [o];
  while (pilha.length) {
    const x = pilha.pop();
    if (!x || typeof x !== 'object') continue;
    if (Array.isArray(x[campo]) && x[campo].length && typeof x[campo][0] === 'object') return x[campo];
    for (const v of Object.values(x)) if (v && typeof v === 'object') pilha.push(v);
  }
  return null;
};
window.enrUm = async ([id, url]) => {
  try {
    const r = await fetch(url.replace(/^https:\/\/[^/]+/, ''), { credentials: 'include' });
    if (r.status !== 200) return 'status ' + r.status;
    const t = await r.text();
    const m = t.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) {
      // lojas sem __NEXT_DATA__ (ex.: Shop2gether): as fotos vêm do bloco padrão de produto (ld+json); tamanhos não vêm
      const lds = [...t.matchAll(/<script type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/g)]
        .map(x => { try { return JSON.parse(x[1]); } catch (e) { return null; } }).flatMap(x => x && x['@graph'] ? x['@graph'] : [x]);
      const prod = lds.find(x => x && x['@type'] === 'Product');
      if (!prod) return 'sem dados';
      const im = [].concat(prod.image || []).map(i => typeof i === 'string' ? i : i.url || i.contentUrl).filter(Boolean);
      ENR.feito[id] = { tam: null, imgs: [...new Set(im)].slice(0, 6) };
      return 'ok';
    }
    const nd = JSON.parse(m[1]);
    const sizes = enrAchar(nd, 'sizes');
    const imgs = (enrAchar(nd, 'images') || (enrAchar(nd, 'visualMedias') || []).filter(v => v.type !== 'video')).sort((a, b) => (a.order || 0) - (b.order || 0)).map(i => i.url || i.src).filter(u => u && /\.(jpe?g|png|webp)/i.test(u));
    ENR.feito[id] = {
      // tamanhos com estoque vendidos pela própria loja (sem vendedores de fora do marketplace)
      tam: sizes && sizes.filter(s => s.isAvailable !== false && s.hasStock !== false && !s.isMarketplace).map(s => s.description || s.name || s.size).filter(Boolean),
      imgs: [...new Set(imgs)].slice(0, 6),
    };
    return 'ok';
  } catch (e) { return 'erro'; }
};
window.enrPasso = async (n = 30) => {   // devagar: 2 páginas por vez (com 8 a Nike bloqueia)
  const lote = ENR.fila.splice(0, n), res = {};
  for (let i = 0; i < lote.length; i += 2) {
    const rs = await Promise.all(lote.slice(i, i + 2).map(enrUm));
    rs.forEach(r => res[r] = (res[r] || 0) + 1);
    if (rs.some(r => /status (403|429)/.test(r))) { lote.slice(i, i + 2).forEach((x, k) => { if (/status/.test(rs[k])) ENR.fila.unshift(x); }); ENR.fila.unshift(...lote.slice(i + 2)); break; }
    await new Promise(r => setTimeout(r, 1200));
  }
  return [res, 'feitas ' + Object.keys(ENR.feito).length, 'faltam ' + ENR.fila.length];
};
window.enrEnviar = async () => {
  const t = 'achei-enr-' + Math.random().toString(36).slice(2, 12);
  const r = await fetch(`https://ntfy.sh/${t}?filename=enr.json`, { method: 'PUT', body: JSON.stringify(ENR.feito) });
  return [r.status, Object.keys(ENR.feito).length, (await r.json()).attachment?.url];
};
'pronto';
