# encoding: utf-8
# Junta tamanhos e fotos lidos das páginas de produto (rotinas/enriquecer_coleta.js) nos catálogos app/extra/<prefixo>-*.json.
# Uso: ruby rotinas/enriquecer_merge.rb arquivo.json prefixo
# Peça com tamanhos lidos: as variantes viram os tamanhos com estoque (mesmo preço). Peça sem nenhum tamanho com estoque sai.
require 'json'
arq, prefixo = ARGV
feito = JSON.parse(File.read(arq, encoding: 'UTF-8'))
dir = File.join(__dir__, '..', 'app', 'extra')
tot = { tam: 0, fotos: 0, esgotadas: 0 }
Dir[File.join(dir, "#{prefixo}-*.json")].each do |f|
  c = JSON.parse(File.read(f, encoding: 'UTF-8'))
  c['produtos'] = c['produtos'].map do |p|
    x = feito[p['id'].to_s]
    next p unless x
    if x['imgs'].is_a?(Array) && x['imgs'].size > (p['imagens'] || []).size
      p['imagens'] = x['imgs']; tot[:fotos] += 1
    end
    if x['tam'].is_a?(Array)
      if x['tam'].empty?
        tot[:esgotadas] += 1
        next nil
      end
      base = p['variantes'][0]
      p['variantes'] = x['tam'].map { |t| base.merge('t' => t.to_s, 'a' => true) }
      tot[:tam] += 1
    end
    p
  end.compact
  File.write(f, JSON.generate(c))
end
puts "tamanhos: #{tot[:tam]} · mais fotos: #{tot[:fotos]} · esgotadas (saíram): #{tot[:esgotadas]}"
