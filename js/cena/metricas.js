/* =========================================================
   MÉTRICAS — o que a pessoa fez durante a exposição
   ---------------------------------------------------------
   Tudo aqui sai de três grandezas que a cena já tem, medidas
   dez vezes por segundo:

     1. a POSIÇÃO da cabeça (a câmera), no mundo;
     2. a DIREÇÃO para onde a cabeça aponta;
     3. a POSIÇÃO de cada animal VISÍVEL naquele instante.

   Nenhum número é sorteado, estimado ou preenchido: se não
   houve dado, a métrica sai vazia (null), e não zero.

   O QUE É MEDIDO (uma linha da tabela "metricas" por nível)

   duracao           s     tempo de medição: só conta enquanto a
                           cena está rodando na tela
   tempo_exposto     s     parte desse tempo com pelo menos um
                           animal visível na cena
   distancia_minima  m     menor distância, no plano do chão,
                           entre a cabeça e o animal visível mais
                           próximo
   distancia_media   m     média dessa distância ao longo do tempo
                           exposto (ponderada pelo tempo)
   aproximacao       m     quanto a PESSOA andou em direção ao
                           animal mais próximo
   afastamento       m     quanto a PESSOA andou para longe dele
   recuos            nº    episódios de afastamento de pelo menos
                           15 cm feitos pela pessoa
   agitacao_media    °/s   quanto a cabeça girou, por segundo
   tempo_olhando     0–1   fração do tempo exposto com algum
                           animal dentro de um cone de 30° à
                           frente do olhar
   deslocamento      m     caminho total percorrido
   aparicoes         nº    animais que surgiram durante o nível
   aparicoes_vistas  nº    quantos deles a pessoa chegou a olhar
   latencia_media    s     tempo médio entre o animal surgir e a
                           pessoa olhar para ele
   som_ligado        0–1   fração do tempo com o som ligado

   POR QUE A APROXIMAÇÃO NÃO É "A DISTÂNCIA DIMINUIU"

   Os animais se movem. Se a distância diminui porque o rato
   veio andando, isso não diz nada sobre a pessoa. Por isso
   aproximação, afastamento e recuos usam só o MOVIMENTO DA
   PESSOA: a cada passo, a parte do deslocamento dela que vai
   na direção do animal mais próximo (aproximação) ou na
   direção contrária (afastamento). O animal parado ou andando
   não muda esses números.

   POR QUE O TEMPO É "TEMPO DE CENA" E NÃO RELÓGIO

   Com a aba em segundo plano, o celular desligado ou o
   aplicativo trocado, a cena para. O relógio não. Contar esse
   tempo como exposição seria registrar uma exposição que não
   aconteceu. Aqui o tempo só anda enquanto a cena roda.

   POR QUE É UM COMPONENTE DO A-FRAME

   Porque precisa ser chamado a cada quadro pelo próprio laço
   de desenho — que é exatamente quando há o que medir.
   ========================================================= */

AFRAME.registerComponent('medidor', {

  schema: {
    /* intervalo entre amostras, em milissegundos. Dez por
       segundo descrevem o comportamento humano tão bem quanto
       sessenta, sem pesar na taxa de quadros. */
    intervalo: { type: 'number', default: 100 },

    /* meio-ângulo do cone que conta como "olhando para o
       animal". 30 graus é aproximadamente a região em que uma
       forma é reconhecida sem mover os olhos. */
    coneGraus: { type: 'number', default: 30 },

    /* quanto a pessoa precisa se afastar, de uma vez, para
       contar um recuo. Abaixo disso é oscilação do próprio
       andar. */
    recuoMinimo: { type: 'number', default: 0.15 },

    /* passos menores que isto (em metros, entre duas amostras)
       são tremor da cabeça ou ruído do rastreamento, e não
       caminhada. Andar devagar, a 0,5 m/s, dá 5 cm por
       amostra: bem acima. */
    passoMinimo: { type: 'number', default: 0.005 },

    /* um quadro que demorou mais que isto (ms) é uma
       interrupção — a aba voltou do segundo plano, o celular
       travou —, e não entra na conta de tempo nem de movimento.
       Um segundo inteiro sem quadro nenhum não é lentidão: é
       pausa. */
    interrupcao: { type: 'number', default: 1000 }
  },

  init: function () {
    this.ativo = false;
    this.zerar();

    /* vetores reaproveitados: criar um Vector3 a cada quadro
       daria lixo para o coletor de memória */
    const T = AFRAME.THREE;
    this.posCamera = new T.Vector3();
    this.posAnimal = new T.Vector3();
    this.maisProximo = new T.Vector3();
    this.frente = new T.Vector3();
    this.paraOAnimal = new T.Vector3();
    this.giroCamera = new T.Quaternion();

    /* No VR Box, segurar um botão recentraliza a cena: o giro
       muda de uma vez, sem a cabeça ter se mexido. Esse salto
       não pode virar "agitação". */
    this.aoRecentralizar = this.descontinuidade.bind(this);
    this.el.sceneEl.addEventListener('vrbox-recentralizou', this.aoRecentralizar);
  },

  remove: function () {
    this.el.sceneEl.removeEventListener('vrbox-recentralizou', this.aoRecentralizar);
  },

  zerar: function () {
    this.tempoAtivo = 0;          // s de cena rodando
    this.desdeUltimaAmostra = 0;  // ms
    this.tempoExposto = 0;        // s com animal visível
    this.tempoOlhando = 0;        // s com animal no cone
    this.tempoComSom = 0;         // s com som ligado
    this.somaDistancia = 0;       // Σ distância × dt
    this.tempoComDistancia = 0;   // s em que houve distância medida
    this.distanciaMinima = Infinity;
    this.giroTotal = 0;           // graus
    this.deslocamento = 0;        // m
    this.aproximacao = 0;         // m
    this.afastamento = 0;         // m
    this.recuos = 0;

    /* "posição radial": a soma do quanto a pessoa se afastou
       (positivo) ou se aproximou (negativo) do animal mais
       próximo. Os recuos são contados sobre ela, com histerese,
       igual se contaria sobre uma distância — mas sem o
       movimento dos animais. */
    this.radial = 0;
    this.recuando = false;
    this.menorRadial = 0;
    this.maiorRadial = 0;

    this.giroAnterior = null;     // Quaternion
    this.passoAnterior = null;    // {x, z} da última posição contada
    this.animalNoPasso = null;    // {x, z} do animal mais próximo nela

    this.pendentes = [];          // aparições ainda não vistas
    this.aparicoes = 0;
    this.latencias = [];
    this.somLigado = false;
  },

  /* ---------------------------------------------------------
     LIGAR, PAUSAR E PARAR

     Quem liga é experiencia.js, quando a pessoa realmente está
     diante da cena (no VR Box, depois de dizer "pronto").
     --------------------------------------------------------- */
  comecar: function (camera, animais) {
    this.camera = camera;
    this.animais = animais || [];
    this.ativo = true;
    this.descontinuidade();
  },

  /* a aba foi para o segundo plano */
  pausar: function () {
    this.ativo = false;
  },

  /* voltou: a medição continua de onde parou */
  retomar: function () {
    if (!this.camera) {
      return;
    }
    this.ativo = true;
    this.descontinuidade();
  },

  parar: function () {
    this.ativo = false;
  },

  /* Depois de uma interrupção, a próxima amostra não pode ser
     comparada com a anterior: o giro e a posição "saltariam". */
  descontinuidade: function () {
    this.giroAnterior = null;
    this.passoAnterior = null;
    this.animalNoPasso = null;
    this.desdeUltimaAmostra = 0;
  },

  definirSom: function (ligado) {
    this.somLigado = Boolean(ligado);
  },

  /* Um animal acabou de surgir. A partir de agora, conta-se o
     tempo até a pessoa olhar para ele. */
  registrarAparicao: function (raiz) {
    if (!this.ativo) {
      return;
    }
    this.aparicoes = this.aparicoes + 1;
    this.pendentes.push({ raiz: raiz, quando: this.tempoAtivo });
  },

  /* ---------------------------------------------------------
     A MEDIÇÃO
     --------------------------------------------------------- */
  tick: function (tempo, intervalo) {
    if (!this.ativo || !this.camera) {
      return;
    }

    if (intervalo > this.data.interrupcao) {
      this.descontinuidade();
      return;
    }

    this.tempoAtivo = this.tempoAtivo + intervalo / 1000;
    this.desdeUltimaAmostra = this.desdeUltimaAmostra + intervalo;
    if (this.desdeUltimaAmostra < this.data.intervalo) {
      return;
    }
    const dt = this.desdeUltimaAmostra / 1000;
    this.desdeUltimaAmostra = 0;

    if (this.somLigado) {
      this.tempoComSom = this.tempoComSom + dt;
    }

    const camera3D = this.camera.object3D;
    camera3D.getWorldPosition(this.posCamera);
    camera3D.getWorldQuaternion(this.giroCamera);

    /* ---------- agitação da cabeça ----------
       O ângulo entre a orientação de agora e a da amostra
       anterior. Calculado pelo quatérnio, e não pelos ângulos
       de Euler: com Euler, virar-se de costas faz o ângulo
       "pular" de +180° para −180°, e um giro de poucos graus
       viraria um de 360°. */
    if (this.giroAnterior) {
      const produto = Math.min(1, Math.abs(this.giroCamera.dot(this.giroAnterior)));
      this.giroTotal = this.giroTotal + 2 * Math.acos(produto) * 180 / Math.PI;
    } else {
      this.giroAnterior = new AFRAME.THREE.Quaternion();
    }
    this.giroAnterior.copy(this.giroCamera);

    /* ---------- o animal visível mais próximo ---------- */
    this.frente.set(0, 0, -1).applyQuaternion(this.giroCamera);
    const cosCone = Math.cos(this.data.coneGraus * Math.PI / 180);

    let menor = Infinity;
    let algumNoCone = false;
    let algumVisivel = false;

    for (let i = 0; i < this.animais.length; i++) {
      const raiz = this.animais[i];
      if (!this.visivel(raiz)) {
        continue;
      }
      algumVisivel = true;
      raiz.object3D.getWorldPosition(this.posAnimal);

      /* Durante um bote ou uma passagem perto do rosto (ver
         comportamentos.js), o animal chega mais perto do que a
         distância do nível POR CONTA PRÓPRIA, por programação.
         Esses instantes ficam fora das medidas de distância, que
         descrevem onde a PESSOA se mantém em relação aos animais;
         eles continuam contando para o olhar e são registrados
         como eventos, com a distância de cada um. */
      if (!raiz.__foraDaRegra) {
        const distancia = Math.hypot(
          this.posCamera.x - this.posAnimal.x,
          this.posCamera.z - this.posAnimal.z
        );
        if (distancia < menor) {
          menor = distancia;
          this.maisProximo.copy(this.posAnimal);
        }
      }

      this.paraOAnimal.subVectors(this.posAnimal, this.posCamera).normalize();
      if (this.frente.dot(this.paraOAnimal) >= cosCone) {
        algumNoCone = true;
        this.marcarVisto(raiz);
      }
    }

    const exposto = algumVisivel;
    const comDistancia = menor < Infinity;

    if (exposto) {
      this.tempoExposto = this.tempoExposto + dt;
      if (algumNoCone) {
        this.tempoOlhando = this.tempoOlhando + dt;
      }
    }
    if (comDistancia) {
      this.tempoComDistancia = this.tempoComDistancia + dt;
      this.somaDistancia = this.somaDistancia + menor * dt;
      if (menor < this.distanciaMinima) {
        this.distanciaMinima = menor;
      }
    }

    /* ---------- deslocamento, aproximação e afastamento ---------- */
    const aqui = { x: this.posCamera.x, z: this.posCamera.z };

    if (!this.passoAnterior) {
      this.passoAnterior = aqui;
      this.animalNoPasso = comDistancia ? { x: this.maisProximo.x, z: this.maisProximo.z } : null;
      return;
    }

    const dx = aqui.x - this.passoAnterior.x;
    const dz = aqui.z - this.passoAnterior.z;
    const passo = Math.hypot(dx, dz);

    /* passo pequeno: não conta, e a posição de referência fica
       onde estava — assim um andar lento acaba contando quando
       somar o bastante, e o tremor nunca soma. */
    if (passo < this.data.passoMinimo) {
      return;
    }

    this.deslocamento = this.deslocamento + passo;

    /* A parte do passo que vai para longe do animal que era o
       mais próximo NO COMEÇO do passo. */
    if (this.animalNoPasso) {
      const ux = this.passoAnterior.x - this.animalNoPasso.x;
      const uz = this.passoAnterior.z - this.animalNoPasso.z;
      const norma = Math.hypot(ux, uz);
      if (norma > 0.001) {
        const radial = (dx * ux + dz * uz) / norma;
        if (radial > 0) {
          this.afastamento = this.afastamento + radial;
        } else {
          this.aproximacao = this.aproximacao - radial;
        }
        this.contarRecuo(radial);
      }
    }

    this.passoAnterior = aqui;
    this.animalNoPasso = comDistancia ? { x: this.maisProximo.x, z: this.maisProximo.z } : null;
  },

  /* Visível de verdade: ele e todos os pais visíveis. Um animal
     que ainda não apareceu, ou que entrou embaixo do sofá, não
     conta como estímulo presente. */
  visivel: function (raiz) {
    let objeto = raiz.object3D;
    while (objeto) {
      if (!objeto.visible) {
        return false;
      }
      objeto = objeto.parent;
    }
    return true;
  },

  /* A primeira vez que a pessoa olha para um animal que acabou
     de surgir fecha a contagem de tempo dele. */
  marcarVisto: function (raiz) {
    for (let i = 0; i < this.pendentes.length; i++) {
      if (this.pendentes[i].raiz === raiz) {
        const latencia = this.tempoAtivo - this.pendentes[i].quando;
        this.latencias.push(latencia);
        this.pendentes.splice(i, 1);
        this.el.emit('animal-visto', { raiz: raiz, latencia: latencia }, false);
        return;
      }
    }
  },

  /* Um recuo é um EPISÓDIO: a pessoa se afastou pelo menos
     "recuoMinimo" desde o ponto mais próximo a que tinha
     chegado. Só volta a poder contar outro depois de se
     aproximar de novo, pelo menos a mesma quantia. Quem anda
     60 cm para trás de uma vez recuou uma vez, e não quatro. */
  contarRecuo: function (radial) {
    this.radial = this.radial + radial;
    const limite = this.data.recuoMinimo;

    if (!this.recuando) {
      this.menorRadial = Math.min(this.menorRadial, this.radial);
      if (this.radial - this.menorRadial >= limite) {
        this.recuos = this.recuos + 1;
        this.recuando = true;
        this.maiorRadial = this.radial;
      }
    } else {
      this.maiorRadial = Math.max(this.maiorRadial, this.radial);
      if (this.maiorRadial - this.radial >= limite) {
        this.recuando = false;
        this.menorRadial = this.radial;
      }
    }
  },

  /* ---------------------------------------------------------
     O RESUMO

     Arredonda só na saída: arredondar a cada amostra somaria
     erro ao longo de milhares delas. Onde não houve dado, sai
     null — "não medido" é diferente de "zero".
     --------------------------------------------------------- */
  resumo: function () {
    const t = this.tempoAtivo;
    const exposto = this.tempoExposto;
    const arredondar = function (valor, casas) {
      return +valor.toFixed(casas);
    };
    const somaLatencias = this.latencias.reduce(function (a, b) { return a + b; }, 0);

    return {
      duracao: arredondar(t, 1),
      tempo_exposto: arredondar(exposto, 1),
      distancia_minima: this.tempoComDistancia > 0 ? arredondar(this.distanciaMinima, 3) : null,
      distancia_media: this.tempoComDistancia > 0
        ? arredondar(this.somaDistancia / this.tempoComDistancia, 3)
        : null,
      aproximacao: arredondar(this.aproximacao, 2),
      afastamento: arredondar(this.afastamento, 2),
      recuos: this.recuos,
      agitacao_media: t > 0 ? arredondar(this.giroTotal / t, 2) : null,
      tempo_olhando: exposto > 0 ? arredondar(this.tempoOlhando / exposto, 3) : null,
      deslocamento: arredondar(this.deslocamento, 2),
      aparicoes: this.aparicoes,
      aparicoes_vistas: this.latencias.length,
      latencia_media: this.latencias.length
        ? arredondar(somaLatencias / this.latencias.length, 2)
        : null,
      som_ligado: t > 0 ? arredondar(this.tempoComSom / t, 3) : null
    };
  }

});
