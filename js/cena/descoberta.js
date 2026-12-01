/* =========================================================
   PORTAS DE ARMÁRIO
   ---------------------------------------------------------
   Os armários da cozinha e o aparador da sala têm portas que
   giram de verdade. A pessoa pode abri-las com um clique (ou
   com a mira), e a experiência pode abri-las sozinha: é assim
   que a aranha sai de dentro do aparador (ver experiencia.js).

   Não há mais animal escondido esperando ser encontrado: os
   animais aparecem por conta própria, num instante combinado.
   ========================================================= */

/* ---------------------------------------------------------
   PORTA
   Gira em torno da dobradiça quando recebe um clique. Avisa
   com o evento "porta-aberta" para quem estiver esperando.
   --------------------------------------------------------- */
AFRAME.registerComponent('porta-armario', {

  schema: {
    /* Positivo abre PARA DENTRO DA SALA. A dobradiça está na
       quina do armário, então o sinal aqui decide se a porta
       varre o ambiente ou atravessa a parede. */
    abertura: { type: 'number', default: 95 },   // graus
    duracao: { type: 'number', default: 700 }
  },

  init: function () {
    this.aberta = false;

    this.el.addEventListener('click', this.abrir.bind(this));

    /* o retângulo que o raio da mira enxerga é a própria porta;
       a classe é posta por cenarios.js */
  },

  abrir: function () {
    if (this.aberta) {
      return;
    }
    this.aberta = true;

    this.el.setAttribute('animation__abrir', {
      property: 'rotation',
      to: '0 ' + this.data.abertura + ' 0',
      dur: this.data.duracao,
      easing: 'easeOutQuad'
    });

    this.el.emit('porta-aberta', null, false);
    console.log('Porta aberta.');
  },

  /* volta a fechar: usada na troca de nível, que acontece na
     mesma página, para a porta do aparador estar fechada quando
     a primeira aranha do nível novo sair */
  fechar: function () {
    if (!this.aberta) {
      return;
    }
    this.aberta = false;
    this.el.removeAttribute('animation__abrir');
    this.el.setAttribute('rotation', '0 0 0');
  }

});
