# encoding: utf-8
# Filtro "Pulseiras e colares" do Achei: procura correntes parecidas com o modelo de referência (correntes-modelos.json)
# nas lojas de correntes-lojas.txt (nacionais) e junta com a coleta da Farfetch feita pelo Mac (correntes-farfetch.json).
# Grava data/correntes.json. Não inventa medida: se a loja não informa, fica nil ("medida não informada" no app).
# Uso (na pasta app/): ruby correntes.rb
require 'json'
require 'cgi'
require 'time'

Dir.chdir(__dir__)
CFG = JSON.parse(File.read('correntes-modelos.json', encoding: 'UTF-8'))
GERAL = CFG['geral']
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'

def baixar(url)
  out = `curl -sL -m 25 -A "#{UA}" "#{url}" 2>/dev/null`
  out.force_encoding('UTF-8').scrub('')
end
def sem_acento(s)
  s.to_s.unicode_normalize(:nfd).gsub(/\p{Mn}/, '').downcase
end
def texto(html)
  CGI.unescapeHTML(html.to_s.gsub(/<(script|style)[^>]*>.*?<\/\1>/mi, ' ').gsub(/<br\s*\/?>|<\/p>|<\/li>/i, "\n").gsub(/<[^>]+>/, ' ')).gsub(/&nbsp;| /, ' ').gsub(/[ \t]+/, ' ')
end
def num(s)
  s.to_s.tr(',', '.').to_f
end
def preco(v)
  return nil if v.nil?
  return v.to_f if v.is_a?(Numeric)
  s = v.to_s.strip
  s = s.delete('.').tr(',', '.') if s =~ /,\d{2}$/
  s.to_f
end

# ---------- leitura de uma página de produto (Shopify, Nuvemshop, WooCommerce e genérico via ld+json) ----------
def ler_produto(url)
  if url =~ %r{/products/([^/?#]+)}
    base = url[%r{https?://[^/]+}]
    j = JSON.parse(baixar("#{base}/products/#{$1}.json"))['product'] rescue nil
    if j
      vs = j['variants'] || []
      disp = vs.select { |v| v['available'] != false }
      v = (disp.empty? ? vs : disp).min_by { |x| x['price'].to_f } || {}
      return { nome: j['title'], url: "#{base}/products/#{j['handle']}", imgs: (j['images'] || []).map { |i| i['src'] }.first(6),
               por: v['price'].to_f, de: v['compare_at_price'].to_f, desc: texto(j['body_html']), opcoes: vs.map { |x| x['title'] }.join(' | '),
               disponivel: vs.any? { |x| x['available'] != false } || vs.none? { |x| x.key?('available') }, marca: j['vendor'] }
    end
  end
  h = baixar(url)
  return nil if h.size < 500
  og = ->(p) { h[/<meta[^>]+property=["']og:#{p}["'][^>]+content=["']([^"']+)/i, 1] || h[/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:#{p}["']/i, 1] }
  nome = CGI.unescapeHTML(og.('title').to_s)
  lds = h.scan(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/m).flatten.map { |x| JSON.parse(x) rescue nil }.compact
  lds = lds.flat_map { |x| x.is_a?(Array) ? x : (x['@graph'] || [x]) }
  prods = lds.select { |x| [x['@type']].flatten.include?('Product') }
  ld = prods.find { |x| sem_acento(x['name']) == sem_acento(nome) } || prods.find { |x| x['url'].to_s.include?(url.split('?').first.sub(%r{/$}, '').split('/').last.to_s) } || (nome.empty? ? prods.first : nil)
  nome = ld['name'] if nome.empty? && ld
  return nil if nome.to_s.empty?
  of = [ld && ld['offers']].flatten.compact.first || {}
  por = preco(of['price'] || of['lowPrice'])
  de = nil
  # Nuvemshop: as variações (com preço antigo) ficam no atributo data-variants
  if (dv = h[/data-variants=["']([^"']+)["']/, 1])
    vs = JSON.parse(CGI.unescapeHTML(dv)) rescue []
    disp = vs.select { |v| v['available'] }
    v = (disp.empty? ? vs : disp).min_by { |x| x['price_number'].to_f }
    if v
      por = v['price_number'].to_f if v['price_number']
      de = v['compare_at_price_number'].to_f if v['compare_at_price_number']
    end
    opcoes = vs.map { |x| [x['option0'], x['option1'], x['option2']].compact.join(' ') }.join(' | ')
    disponivel = vs.empty? ? true : vs.any? { |x| x['available'] }
  end
  # WooCommerce: preço antigo riscado
  if de.nil? && (d = h[/<del[^>]*>.*?([\d.]+,\d{2})/m, 1]) && h =~ /woocommerce/i
    de = preco(d)
  end
  disponivel = !of['availability'].to_s.include?('OutOfStock') if disponivel.nil?
  imgs = [ld && ld['image']].flatten.compact.map { |i| i.is_a?(Hash) ? i['url'] || i['contentUrl'] : i }.compact
  imgs = [og.('image')].compact if imgs.empty?
  desc = [ld && ld['description'], texto(h[/<div[^>]+(?:itemprop=["']description["']|class=["'][^"']*(?:product-description|description|woocommerce-product-details__short-description|tab-description)[^"']*["'])[^>]*>(.*?)<\/div>\s*<\/div>/mi, 1])].compact.join("\n")
  # ficha técnica escrita no texto da página ("Comprimento: 21cm; Espessura: 4mm; Fecho Mosquetão")
  ficha = texto(h)[/.{0,120}(?:comprimento|espessura|largura)\s*:.{0,300}/i].to_s
  desc = [desc, ficha, CGI.unescapeHTML(og.('description').to_s), texto(h[/<div class=["'][^"']*user-content[^"']*["'][^>]*>(.*?)<\/div>/m, 1])].join("\n")
  { nome: CGI.unescapeHTML(nome), url: og.('url') || url, imgs: imgs.map { |i| i.sub(%r{^//}, 'https://').sub(%r{^http://}, 'https://') }.uniq.first(6), por: por, de: de, desc: CGI.unescapeHTML(desc), opcoes: opcoes.to_s, disponivel: disponivel }
end

# ---------- medidas, material e regras ----------
def medidas(p, tipo)
  t = sem_acento("#{p[:nome]} | #{p[:opcoes]} | #{p[:desc]}")
  larg = nil
  # largura: "4,5mm" no nome, ou "largura/espessura/elo: 4,5 mm" na descrição
  [sem_acento(p[:nome]), t].each do |s|
    larg ||= s[/(?:largura|espessura|elo|grossura)\s*(?:aprox\.?|do elo)?\s*[:\-]?\s*(\d+(?:[.,]\d+)?)\s*mm/, 1]
    larg ||= s[/(\d+(?:[.,]\d+)?)\s*mm/, 1]
  end
  larg = num(larg) if larg
  larg = nil if larg && (larg < 1 || larg > 20)
  # comprimento: todos os "NN cm" do nome, das opções e da descrição; fica o que cai na faixa do tipo
  faixa = GERAL['tipos'][tipo]['comprimento_cm']
  cms = t.scan(/(\d{2}(?:[.,]\d)?)\s*cm/).flatten.map { |x| num(x) }.select { |x| x >= 14 && x <= 90 }.uniq
  dentro = cms.select { |x| x >= faixa[0] && x <= faixa[1] }
  comp = dentro.min_by { |x| (x - (faixa[0] + faixa[1]) / 2.0).abs }
  { largura: larg, comprimento: comp, comprimentos: cms, fora_da_faixa: comp.nil? && !cms.empty? }
end

def avaliar(p, mod, origem, loja)
  n = sem_acento(p[:nome]); t = sem_acento("#{p[:nome]} #{p[:desc]}")
  return [nil, 'não é o modelo'] unless n =~ /#{mod['palavras']}/ || (origem == 'Importado' && t =~ /#{mod['palavras']}/)
  return [nil, 'outro tipo de corrente'] if n =~ /#{mod['nao_aceitar']}/
  return [nil, 'dourada, banhada ou fora do estilo'] if n =~ /#{GERAL['nao_aceitar']}/
  tipo = GERAL['tipos'].find { |_, v| n =~ /#{v['palavras']}/ }.to_a.first
  return [nil, 'não é pulseira nem colar'] unless tipo
  mat = GERAL['materiais_aceitos'].find { |_, re| t =~ /#{re}/ }.to_a.first
  return [nil, 'material não é prata 925 nem aço'] unless mat
  return [nil, 'esgotada'] unless p[:disponivel]
  por = p[:por].to_f; de = p[:de].to_f > por ? p[:de].to_f : nil
  return [nil, 'sem preço'] if por <= 0
  return [nil, "acima de R$ #{GERAL['preco_maximo']}"] if por > GERAL['preco_maximo']
  m = medidas(p, tipo)
  lf = mod['largura_mm']
  return [nil, "largura #{m[:largura]} mm fora de #{lf.join('–')} mm"] if m[:largura] && (m[:largura] < lf[0] || m[:largura] > lf[1])
  return [nil, "comprimento #{m[:comprimentos].join('/')} cm fora da faixa"] if m[:fora_da_faixa]
  fecho = t =~ /lagosta|mosquet|lobster/ ? 'Lagosta' : t =~ /gaveta|box clasp/ ? 'Gaveta' : t =~ /fecho/ ? 'Outro' : nil
  ideal = mod['largura_ideal_mm']
  # nota de parecença (0 a 100): modelo + material + largura + comprimento + fecho
  nota = 45 + (mat == 'Prata 925' ? 20 : 10)
  nota += m[:largura] ? (m[:largura] >= ideal[0] && m[:largura] <= ideal[1] ? 20 : 10) : 0
  nota += m[:comprimento] ? 8 : 0
  nota += fecho == 'Lagosta' ? 7 : 0
  muito = mat == 'Prata 925' && m[:largura] && m[:largura] >= ideal[0] && m[:largura] <= ideal[1]
  [{ modelo: mod['_id'], tipo: tipo, origem: origem, loja: loja, marca: p[:marca] || loja, nome: p[:nome], url: p[:url], img: p[:imgs][0], imgs: p[:imgs],
     por: por.round(2), de: de&.round(2), off: de ? ((1 - por / de) * 100).round : 0, material: mat,
     largura: m[:largura], comprimento: m[:comprimento], fecho: fecho, nota: [nota, 100].min, muitoParecida: !!muito }, nil]
end

# ---------- coleta ----------
lojas = File.readlines('correntes-lojas.txt', encoding: 'UTF-8').map(&:strip).reject { |l| l.empty? || l.start_with?('#') }.map { |l| l.split('|').map(&:strip) }
itens = []; motivos = Hash.new(0)
CFG['modelos'].each { |id, mod| mod['_id'] = id }
lojas.each do |nome, busca, modelo|
  mod = CFG['modelos'][modelo] or next
  host = busca[%r{https?://[^/]+}]
  # o 2º campo pode ter vários endereços separados por " ; ": com {q} é busca (um por termo);
  # sem {q} é uma página de categoria, lida com até 4 páginas
  enderecos = busca.split(/\s+;\s+/).flat_map do |e|
    e.include?('{q}') ? mod['buscas'].map { |q| e.sub('{q}', CGI.escape(q)) } : (1..4).map { |n| n == 1 ? e : e + (e.include?('?') ? '&' : '?') + "page=#{n}" }
  end
  links = enderecos.flat_map do |endereco|
    h = baixar(endereco)
    h.scan(/href=["']([^"'#]+)["']/).flatten.map { |u| u.start_with?('/') ? host + u : u }
     .select { |u| u.start_with?(host) && u =~ %r{/(produtos?|products|p)/} && sem_acento(u) =~ /marin|mariner|anchor|ancora/ }
     .map { |u| u.sub(/\?.*$/, '') }
  end.uniq.first(60)
  achou = 0
  links.each do |u|
    p = ler_produto(u) or next
    it, motivo = avaliar(p, mod, 'Nacional', nome)
    if it then itens << it; achou += 1 else motivos[motivo] += 1 end
    puts "   #{it ? "OK " : "-- "}#{p[:nome]} · R$ #{p[:por]}#{p[:de].to_f > 0 ? " (de #{p[:de]})" : ""} · #{motivo || "#{it[:largura]}mm #{it[:comprimento]}cm"}" if ENV["DEBUG"]
  end
  puts "#{nome}: #{links.size} peças olhadas, #{achou} entraram"
end

# Farfetch (coletada pelo Mac: correntes-farfetch.json = [{nome, marca, url, img, imgs, por, de, desc}])
if File.exist?('correntes-farfetch.json')
  ff = JSON.parse(File.read('correntes-farfetch.json', encoding: 'UTF-8')) rescue []
  ok = 0
  CFG['modelos'].each_value do |mod|
    ff.each do |x|
      p = { nome: x['nome'], url: x['url'], imgs: x['imgs'] || [x['img']].compact, por: x['por'], de: x['de'], desc: x['desc'].to_s, opcoes: x['tam'].to_s, disponivel: true, marca: x['marca'] }
      it, motivo = avaliar(p, mod, 'Importado', 'Farfetch')
      if it then itens << it; ok += 1 else motivos[motivo] += 1 end
    end
  end
  puts "Farfetch: #{ff.size} peças olhadas, #{ok} entraram"
end

itens.uniq! { |i| i[:url] }
# preço bom: até o preço de referência do modelo (prata 925, 4,5 mm), proporcional à largura; com 3+ parecidas, também vale
# ficar até a mediana delas. Aço inox tem referência menor (metade).
itens.each do |i|
  mod = CFG['modelos'][i[:modelo]]
  ref = mod['preco_referencia'][i[:tipo]].to_f * ((i[:largura] || 4.5) / 4.5) * (i[:material] == 'Aço inox' ? 0.5 : 1)
  pares = itens.select { |o| o[:tipo] == i[:tipo] && (i[:largura].nil? || o[:largura].nil? || (o[:largura] - i[:largura]).abs <= 1) }.map { |o| o[:por] }.sort
  med = pares.size >= 3 ? pares[pares.size / 2] : 0
  i[:referencia] = ref.round
  i[:precoBom] = i[:por] <= [ref, med].max
end
mostrados = itens.select { |i| i[:off] > 0 || i[:precoBom] }   # só promoção ou preço bom (pedido do usuário)
motivos['nem promoção nem preço bom'] += itens.size - mostrados.size
modelos = CFG['modelos'].transform_values { |m| { nome: m['nome'], descricao: m['descricao'], largura_mm: m['largura_mm'], largura_ideal_mm: m['largura_ideal_mm'] } }
File.write('data/correntes.json', JSON.pretty_generate(atualizado: Time.now.utc.iso8601, preco_maximo: GERAL['preco_maximo'], modelos: modelos, itens: mostrados, fora: motivos))
puts "Correntes: #{mostrados.size} no app (#{itens.size} parecidas no total). Fora: #{motivos.map { |k, v| "#{v} #{k}" }.join(', ')}"
