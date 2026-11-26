/* =========================================================
   PÁGINA INICIAL — os cinco níveis
   ---------------------------------------------------------
   Monta a seção "Os cinco níveis" a partir de dados.js, a
   mesma fonte que a experiência usa. Assim, o que a página
   inicial diz de cada nível é sempre o que o nível faz: se um
   número mudar em dados.js, ele muda aqui também.

   Roda ANTES de base.js, para que os cartões criados aqui
   recebam a mesma animação de entrada do resto da página.

   Depende de: dados.js.
   ========================================================= */

(function () {
  const lista = document.querySelector('#listaNiveis');
  if (!lista || typeof NIVEIS === 'undefined') {
    return;
  }

  function metros(valor) {
    return valor.toFixed(2).replace('.', ',') + ' m';
  }

  /* o intervalo entre o menor e o maior valor dos cinco animais */
  function intervalo(valores, formatar) {
    const menor = Math.min.apply(null, valores);
    const maior = Math.max.apply(null, valores);
    return menor === maior
      ? formatar(menor)
      : formatar(menor).replace(' m', '') + '–' + formatar(maior);
  }

  /* 0 a 1: o quanto este nível é mais intenso que o primeiro,
     em cada dimensão. Só serve para o tamanho das barrinhas. */
  const maisPerto = function (nivel) { return 1 - nivel.proporcao; };
  const maiorQuantidade = Math.max.apply(null, NIVEIS.map(function (n) { return n.quantidade; }));

  NIVEIS.forEach(function (nivel) {
    const distancias = ANIMAIS.map(function (a) { return distanciaDoNivel(a, nivel); });
    const quantidades = ANIMAIS.map(function (a) { return quantidadeDoNivel(a, nivel); });
    const ritmo = nivel.ritmo || 1;

    const dimensoes = [
      { nome: 'Os animais chegam a', valor: intervalo(distancias, metros),
        barra: 0.15 + 0.85 * maisPerto(nivel) },
      { nome: 'Animais', valor: intervalo(quantidades, String),
        barra: nivel.quantidade / maiorQuantidade },
      { nome: 'Ritmo', valor: ritmo < 1 ? 'calmo' : 'natural',
        barra: ritmo },
      { nome: 'Toque', valor: nivel.interacao ? 'permitido' : 'não',
        barra: nivel.interacao ? 1 : 0 }
    ];

    const item = document.createElement('li');
    item.className = 'nivel revelar';
    item.innerHTML = `
      <div class="nivel__cabeca">
        <span class="nivel__numero">${nivel.numero}</span>
        <h3 class="nivel__nome">${nivel.nome}</h3>
      </div>
      <p class="nivel__texto">${nivel.descricao}</p>
      <dl class="nivel__dimensoes">
        ${dimensoes.map(function (d) {
          return `
            <div class="dimensao-nivel">
              <dt>${d.nome}</dt>
              <dd>
                <span class="dimensao-nivel__barra" aria-hidden="true">
                  <span style="width: ${Math.round(d.barra * 100)}%"></span>
                </span>
                <span class="dimensao-nivel__valor">${d.valor}</span>
              </dd>
            </div>`;
        }).join('')}
      </dl>
    `;
    lista.appendChild(item);
  });
})();
