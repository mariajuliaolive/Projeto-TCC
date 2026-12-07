#!/bin/sh
# Compila os gráficos dos resultados e gera, em latex/figures/, as
# imagens PNG (300 dpi) usadas pelo PDF e pelo Word.
# Uso: sh latex/figures/fontes/compilar.sh
set -e
cd "$(dirname "$0")"
for f in grafico-*.tex; do
  nome="${f%.tex}"
  pdflatex -interaction=nonstopmode -halt-on-error "$f" > /dev/null
  pdftoppm -png -r 300 -singlefile "$nome.pdf" "../$nome"
  rm -f "$nome.aux" "$nome.log" "$nome.pdf"
  echo "ok: figures/$nome.png"
done
