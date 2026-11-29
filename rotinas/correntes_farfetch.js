// Correntes na Farfetch para o filtro "Pulseiras e colares" do Achei (modelo marinheiro / anchor / mariner).
// Uso pelo navegador do app Claude: abra uma destas buscas e, em cada uma, cole este arquivo e rode  ffCorr()  (devolve a lista):
//   https://www.farfetch.com/br/shopping/men/search/items.aspx?q=anchor%20chain%20bracelet
//   https://www.farfetch.com/br/shopping/men/search/items.aspx?q=mariner%20chain
//   https://www.farfetch.com/br/shopping/men/search/items.aspx?q=anchor%20chain%20necklace
// Junte as peças com "anchor" ou "mariner" no nome em app/correntes-farfetch.json
// ([{marca, nome, por, de, url, imgs, desc}]); o robô (app/correntes.rb) aplica as regras de preço, material e medida.
// A Farfetch bloqueia (403) depois de poucas páginas: se bloquear, siga com o que já tem.
window.ffCorr = () => {
  const h = window.__HYDRATION_STATE__;
  const est = (typeof h === 'string' ? JSON.parse(h) : h).apolloInitialState;
  const rq = est.ROOT_QUERY, ck = Object.keys(rq).find(k => k.startsWith('productCatalog'));
  return rq[ck].edges.map(({ node: x }) => {
    const pp = x.productPrice || {};
    const full = pp.full?.value?.raw || x.price?.fullPriceValue?.raw || 0, fin = pp.final?.value?.raw || x.price?.value?.raw || 0;
    return { marca: est[x.brand?.__ref]?.name || '', nome: x.shortDescription, de: full > fin ? full : null, por: fin,
      url: 'https://www.farfetch.com/br' + x.resourceIdentifier.path, imgs: (x.images || []).sort((a, b) => a.order - b.order).map(i => i.size480?.url).filter(Boolean), desc: x.shortDescription };
  }).filter(x => /anchor|mariner/i.test(x.nome));
};
'pronto';
