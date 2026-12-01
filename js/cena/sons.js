/* =========================================================
   SONS DOS ANIMAIS
   ---------------------------------------------------------
   Antes havia UM som por cena, em laço, preso ao lugar do
   animal principal: tocava sem parar, viesse de onde viesse o
   animal, fizesse ele o que fizesse.

   Agora cada som é um ACONTECIMENTO: toca uma vez, sai de onde
   está o animal que o produziu e acompanha esse animal
   enquanto dura. Quem decide quando é o comportamento do
   animal (comportamentos.js, evento "vida-som"):

     rato     guincho ao parar (às vezes); patas ao correr
     barata   patas a cada arrancada
     sapo     coaxar ao parar (às vezes); um baque leve ao pousar
     cobra    farfalhar nas folhas ao começar a rastejar;
              sibilo quando a pessoa chega perto
     aranha   nenhum: aranhas não fazem som audível. O que se
              ouve é a porta do aparador rangendo quando ela sai.

   Qual arquivo toca em cada caso está em dados.js (campo
   "sons" de cada animal), junto com o volume.

   POR QUE UM "POOL" DE EMISSORES

   Uma fonte de áudio por animal seriam 24 fontes na cozinha
   do nível 5. Aqui há poucas por tipo de som (2 ou 3), e cada
   uma vai até o animal que precisa dela. Se todas estiverem
   ocupadas, o som simplesmente não toca: com tantos bichos,
   ninguém percebe a falta de um guincho, mas percebe a
   cacofonia.

   Depende de: A-Frame (componente "sound").
   ========================================================= */

/* ---------------------------------------------------------
   Componente que faz um emissor acompanhar um objeto enquanto
   o som toca.
   --------------------------------------------------------- */
AFRAME.registerComponent('voz-segue', {
  init: function () {
    this.alvo = null;
    this.ate = 0;
  },

  seguir: function (objeto3D, segundos) {
    this.alvo = objeto3D;
    this.ate = performance.now() + segundos * 1000;
  },

  ocupada: function () {
    return performance.now() < this.ate;
  },

  tick: function () {
    if (!this.alvo) {
      return;
    }
    if (!this.ocupada()) {
      this.alvo = null;
      return;
    }
    this.alvo.getWorldPosition(this.el.object3D.position);
  }
});

/* ---------------------------------------------------------
   criarVozes(pai, definicoes)

   definicoes: { nome: { arquivo, volume, duracao, intervalo } }
     duracao    quanto o som dura (s): o tempo que o emissor
                fica ocupado acompanhando o animal
     intervalo  menor tempo (s) entre dois toques deste som,
                somando todos os animais: evita que dez baratas
                arrancando juntas virem um chiado contínuo

   Devolve { tocar(nome, objeto3D, forcar), ligar(sim) }.
   --------------------------------------------------------- */
function criarVozes(pai, definicoes) {
  const vozes = {};
  let ligado = false;

  Object.keys(definicoes || {}).forEach(function (nome) {
    const def = definicoes[nome];
    const emissores = [];
    for (let i = 0; i < (def.emissores || 2); i++) {
      const emissor = document.createElement('a-entity');
      emissor.setAttribute('sound', {
        src: 'url(' + def.arquivo + ')',
        autoplay: false,
        loop: false,
        positional: true,
        refDistance: def.refDistance || 1,
        rolloffFactor: 1.2,
        maxDistance: 20,
        volume: def.volume || 0.8,
        poolSize: 1
      });
      emissor.setAttribute('voz-segue', '');
      pai.appendChild(emissor);
      emissores.push(emissor);
    }
    vozes[nome] = { def: def, emissores: emissores, ultimo: -Infinity };
  });

  /* forcar: ignora o intervalo mínimo (o som do bote e o do voo
     acompanham um movimento e não podem ser pulados) */
  function tocar(nome, objeto3D, forcar) {
    const voz = vozes[nome];
    if (!ligado || !voz || !objeto3D) {
      return false;
    }
    const agora = performance.now();
    if (!forcar && agora - voz.ultimo < (voz.def.intervalo || 0) * 1000) {
      return false;
    }
    const livre = voz.emissores.find(function (emissor) {
      const segue = emissor.components['voz-segue'];
      const som = emissor.components.sound;
      return segue && !segue.ocupada() && som && som.loaded;
    });
    if (!livre) {
      return false;
    }
    voz.ultimo = agora;
    livre.components['voz-segue'].seguir(objeto3D, voz.def.duracao || 1);
    objeto3D.getWorldPosition(livre.object3D.position);
    livre.components.sound.stopSound();
    livre.components.sound.playSound();
    return true;
  }

  return {
    tocar: tocar,
    ligar: function (sim) { ligado = Boolean(sim); }
  };
}
