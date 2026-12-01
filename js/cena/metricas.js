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

   MEDIDAS EXTRAS DO NÍVEL (evento "resumo-do-nivel")

   rastreio_posicional  sim/não  se o aparelho acompanha a POSIÇÃO
                              da cabeça (óculos de RV de seis graus
                              de liberdade). Detectado pelos dados:
                              a altura da cabeça variou mais de 2 cm
                              no nível. No computador, no celular e
                              no VR Box ela é fixa.

   tempo_de_costas      0–1   fração do tempo, com algum animal à
                              vista na cena, em que o animal mais
                              próximo estava às costas da pessoa
                              (a mais de 100° da frente do olhar,
                              no plano do chão): virar-se de costas
   tempo_alem_do_nivel  0–1   fração do tempo em que a pessoa ficou
                              MAIS PERTO de um animal do que a
                              distância do nível (só a própria
                              pessoa consegue isso: os animais param
                              nela)

   REAÇÕES (evento "reacao", um por momento-chave)

   Nos momentos em que um animal vem até a pessoa, de propósito,
   abre-se uma JANELA DE REAÇÃO, ancorada no animal (ou na porta do
   armário):

     pes              do instante em que ele chega aos pés até ir
                      embora (no máximo 8 s)
     bote             4 s a partir do início do bote
     rosto            da passagem perto do rosto até 1 s depois de
                      ela terminar (no máximo 7 s)
     armario          4 s a partir da abertura de um armário com
                      baratas, só se a pessoa estiver a até 2 m da
                      porta (de longe, não há o que medir)

   Em cada janela:

     recuo_m            o quanto a pessoa se afastou do animal (a
                        parte do deslocamento dela que vai para longe
                        da posição dele no início da janela), no
                        máximo alcançado
     latencia_recuo_s   quanto tempo levou para se afastar 15 cm
                        (null se não se afastou)
     deslocamento_m     maior afastamento da cabeça (3D) em relação
                        ao ponto onde o animal estava no início
     abaixou_m          o quanto a cabeça desceu (agachar, desviar)
                        Os dois só existem com rastreio posicional;
                        sem ele, saem null (não medidos), e não 0.
     olhando            fração da janela com o animal a menos de 30°
                        do centro do olhar
     agitacao           giro da cabeça na janela (°/s)
     agitacao_base      giro médio da cabeça nos segundos ANTES da
                        janela (média móvel de 5 s), para comparação
     sobressalto        agitacao ≥ 60°/s e ≥ 2 × agitacao_base
     distancia_min_m    a menor distância (no chão) ao animal
     desconforto        o maior autorrelato feito durante a janela
                        ou até 10 s depois dela (null se nenhum)
     reacao             "recuou"   recuo_m ≥ 0,15 (no rosto, com
                                   rastreio posicional, também afastar
                                   a cabeça 10 cm ou abaixar 8 cm)
                        "desviou"  não recuou e olhou o animal menos
                                   de 30% da janela
                        "permaneceu"  nenhum dos dois

   A classificação é DESCRITIVA: diz o que a pessoa fez, com os
   números que a decidiram. Não é escore clínico.

   ATENÇÃO AO DISPOSITIVO: no computador a cabeça gira pelo mouse,
   e recuar é apertar uma tecla; no VR Box e no celular o giro é o
   da cabeça, e recuar é usar o controle; só nos óculos o recuo é
   um passo. Agitação, sobressalto e recuo devem ser comparados
   DENTRO de cada dispositivo.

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

/* janelas de reação (ver o cabeçalho) */
const REACAO_RECUO = 0.15;          // m para contar como recuo
const REACAO_CABECA = 0.10;         // m de deslocamento da cabeça (rosto)
const REACAO_ABAIXOU = 0.08;        // m que a cabeça desce (rosto)
const REACAO_OLHAR = 0.3;           // abaixo disto, desviou o olhar
const REACAO_SOBRESSALTO = 60;      // °/s
const REACAO_DESCONFORTO_DEPOIS = 10;  // s depois da janela que ainda contam
const REACAO_BASE = 5;              // s da média móvel do giro "de base"
const ARMARIO_PERTO = 2;            // m: mais longe que isso, a porta não conta
const RASTREIO_POSICIONAL = 0.02;   // m de variação da altura da cabeça
const DE_COSTAS = 100;              // ° entre o olhar e o animal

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

    this.tempoDeCostas = 0;       // s com o animal mais próximo às costas
    this.tempoAlemDoNivel = 0;    // s mais perto que a distância do nível
    this.agitacaoBase = null;     // °/s, média móvel antes das janelas
    this.alturaMin = Infinity;    // m, para detectar rastreio posicional
    this.alturaMax = -Infinity;
    this.janelas = [];            // reações em andamento
    this.aguardando = [];         // fechadas, esperando um relato tardio
    this.reacoesFeitas = [];      // resumos já emitidos
  },

  /* ---------------------------------------------------------
     LIGAR, PAUSAR E PARAR

     Quem liga é experiencia.js, quando a pessoa realmente está
     diante da cena (no VR Box, depois de dizer "pronto").
     --------------------------------------------------------- */
  comecar: function (camera, animais, opcoes) {
    this.desligarOuvintes();
    this.camera = camera;
    this.animais = animais || [];
    this.distanciaNivel = (opcoes && opcoes.distanciaNivel) || null;
    this.ativo = true;
    this.descontinuidade();
    this.ligarOuvintes();
  },

  /* Os momentos-chave vêm dos próprios animais (comportamentos.js):
     a ida aos pés, o bote e a passagem perto do rosto. */
  ligarOuvintes: function () {
    const medidor = this;
    this.ouvintes = [];
    this.animais.forEach(function (raiz) {
      const ouvir = function (nome, funcao) {
        raiz.addEventListener(nome, funcao);
        medidor.ouvintes.push([raiz, nome, funcao]);
      };
      ouvir('animal-pes', function (e) {
        const fase = e.detail && e.detail.fase;
        if (fase === 'chegou') {
          medidor.abrirReacao('pes', raiz.object3D, 8);
        } else if (fase === 'fim') {
          medidor.fecharReacao('pes', raiz.object3D);
        }
      });
      ouvir('animal-bote', function (e) {
        if (e.detail && e.detail.fase === 'inicio') {
          medidor.abrirReacao('bote', raiz.object3D, 4);
        }
      });
      ouvir('animal-passagem', function (e) {
        const fase = e.detail && e.detail.fase;
        if (fase === 'inicio') {
          medidor.abrirReacao('rosto', raiz.object3D, 7, { variante: e.detail.tipo });
        } else if (fase === 'fim') {
          /* mais 1 s depois da passagem: a reação vem com atraso */
          medidor.janelas.forEach(function (j) {
            if (j.tipo === 'rosto' && j.alvo === raiz.object3D) {
              j.ate = Math.min(j.ate, medidor.tempoAtivo + 1);
            }
          });
        }
      });
    });
  },

  desligarOuvintes: function () {
    (this.ouvintes || []).forEach(function (o) {
      o[0].removeEventListener(o[1], o[2]);
    });
    this.ouvintes = [];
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
    /* fecha as janelas abertas e emite as que esperavam um relato
       tardio: a sessão acabou */
    this.janelas.slice().forEach(function (j) {
      this.encerrarJanela(j);
    }, this);
    this.aguardando.slice().forEach(function (j) {
      this.emitirReacao(j);
    }, this);
    this.desligarOuvintes();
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
    this.alturaMin = Math.min(this.alturaMin, this.posCamera.y);
    this.alturaMax = Math.max(this.alturaMax, this.posCamera.y);

    /* ---------- agitação da cabeça ----------
       O ângulo entre a orientação de agora e a da amostra
       anterior. Calculado pelo quatérnio, e não pelos ângulos
       de Euler: com Euler, virar-se de costas faz o ângulo
       "pular" de +180° para −180°, e um giro de poucos graus
       viraria um de 360°. */
    let giroAgora = null;
    if (this.giroAnterior) {
      const produto = Math.min(1, Math.abs(this.giroCamera.dot(this.giroAnterior)));
      giroAgora = 2 * Math.acos(produto) * 180 / Math.PI;
      this.giroTotal = this.giroTotal + giroAgora;
      /* a base: média móvel do giro, só fora das janelas de reação */
      if (!this.janelas.length) {
        const k = 1 - Math.exp(-dt / REACAO_BASE);
        const porSegundo = giroAgora / dt;
        this.agitacaoBase = this.agitacaoBase === null ? porSegundo
          : this.agitacaoBase + (porSegundo - this.agitacaoBase) * k;
      }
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
      /* mais perto do que os animais chegam sozinhos */
      if (this.distanciaNivel && menor < this.distanciaNivel) {
        this.tempoAlemDoNivel = this.tempoAlemDoNivel + dt;
      }
      /* de costas para o animal mais próximo: o ângulo, no chão,
         entre a frente do olhar e a direção dele */
      const fx = this.frente.x, fz = this.frente.z;
      const ax = this.maisProximo.x - this.posCamera.x, az = this.maisProximo.z - this.posCamera.z;
      const nf = Math.hypot(fx, fz), na = Math.hypot(ax, az);
      if (nf > 0.01 && na > 0.01) {
        const cos = (fx * ax + fz * az) / (nf * na);
        if (cos < Math.cos(DE_COSTAS * Math.PI / 180)) {
          this.tempoDeCostas = this.tempoDeCostas + dt;
        }
      }
    }

    /* ---------- janelas de reação ---------- */
    this.atualizarJanelas(dt, giroAgora, cosCone);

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
     JANELAS DE REAÇÃO (ver o cabeçalho)
     --------------------------------------------------------- */
  abrirReacao: function (tipo, alvo, duracaoMaxima, extra) {
    if (!this.ativo || !this.camera || !alvo) {
      return;
    }
    const T = AFRAME.THREE;
    const cam = new T.Vector3();
    const ani = new T.Vector3();
    this.camera.object3D.getWorldPosition(cam);
    alvo.getWorldPosition(ani);
    let ux = cam.x - ani.x, uz = cam.z - ani.z;
    const n = Math.hypot(ux, uz);
    const dist0 = cam.distanceTo(ani);
    if (n > 0.001) { ux /= n; uz /= n; } else { ux = 0; uz = 0; }
    /* a porta do armário só conta com a pessoa perto dela */
    if (tipo === 'armario' && n > ARMARIO_PERTO) {
      return;
    }
    this.janelas.push({
      tipo: tipo, alvo: alvo, extra: extra || null,
      inicio: this.tempoAtivo, ate: this.tempoAtivo + duracaoMaxima,
      cam0: cam, y0: cam.y, ux: ux, uz: uz, ani0: ani, dist0: dist0,
      t: 0, olhando: 0, giro: 0, recuo: 0, latencia: null, desloc: 0, abaixou: 0,
      distMin: Infinity, desconforto: null,
      base: this.agitacaoBase
    });
  },

  fecharReacao: function (tipo, alvo) {
    this.janelas.filter(function (j) { return j.tipo === tipo && j.alvo === alvo; })
      .forEach(function (j) { this.encerrarJanela(j); }, this);
  },

  atualizarJanelas: function (dt, giroAgora, cosCone) {
    if (!this.janelas.length && !this.aguardando.length) {
      return;
    }
    const ani = this.posAnimal;
    this.janelas.slice().forEach(function (j) {
      j.t = j.t + dt;
      if (giroAgora !== null) {
        j.giro = j.giro + giroAgora;
      }
      /* a parte do deslocamento da pessoa que vai para longe do
         animal (na direção de onde ele estava, no início) */
      const dx = this.posCamera.x - j.cam0.x;
      const dz = this.posCamera.z - j.cam0.z;
      /* deslocamento_m: o quanto a cabeça se afastou, em 3D, do
         ponto onde o animal estava no início (só com rastreio
         posicional é movimento do corpo) */
      const recuo = dx * j.ux + dz * j.uz;
      if (recuo > j.recuo) { j.recuo = recuo; }
      if (j.latencia === null && recuo >= REACAO_RECUO) { j.latencia = this.tempoAtivo - j.inicio; }
      j.desloc = Math.max(j.desloc, this.posCamera.distanceTo(j.ani0) - j.dist0);
      j.abaixou = Math.max(j.abaixou, j.y0 - this.posCamera.y);
      /* olhando para ESTE animal */
      j.alvo.getWorldPosition(ani);
      this.paraOAnimal.subVectors(ani, this.posCamera).normalize();
      if (this.frente.dot(this.paraOAnimal) >= cosCone) {
        j.olhando = j.olhando + dt;
      }
      j.distMin = Math.min(j.distMin, Math.hypot(ani.x - this.posCamera.x, ani.z - this.posCamera.z));
      if (this.tempoAtivo >= j.ate) {
        this.encerrarJanela(j);
      }
    }, this);
    /* as fechadas esperam 10 s por um relato de desconforto */
    this.aguardando.slice().forEach(function (j) {
      if (this.tempoAtivo - j.fim >= REACAO_DESCONFORTO_DEPOIS) {
        this.emitirReacao(j);
      }
    }, this);
  },

  encerrarJanela: function (j) {
    const i = this.janelas.indexOf(j);
    if (i === -1) {
      return;
    }
    this.janelas.splice(i, 1);
    j.fim = this.tempoAtivo;
    this.aguardando.push(j);
  },

  /* um autorrelato conta para as janelas abertas e para as que
     fecharam há menos de 10 s */
  registrarDesconforto: function (valor) {
    this.janelas.concat(this.aguardando).forEach(function (j) {
      j.desconforto = j.desconforto === null ? valor : Math.max(j.desconforto, valor);
    });
  },

  emitirReacao: function (j) {
    const i = this.aguardando.indexOf(j);
    if (i !== -1) {
      this.aguardando.splice(i, 1);
    }
    const r = function (v, casas) { return v === null || !isFinite(v) ? null : +v.toFixed(casas); };
    const t = Math.max(j.t, 0.001);
    const olhando = j.olhando / t;
    const agitacao = j.giro / t;
    const posicional = this.temRastreioPosicional();
    const recuou = j.recuo >= REACAO_RECUO
      || (posicional && j.tipo === 'rosto' && (j.desloc >= REACAO_CABECA || j.abaixou >= REACAO_ABAIXOU));
    const indice = this.animais.findIndex(function (raiz) { return raiz.object3D === j.alvo; });
    const resumo = {
      tipo: j.tipo,
      indice: indice === -1 ? null : indice,
      variante: j.extra && j.extra.variante ? j.extra.variante : undefined,
      inicio_s: r(j.inicio, 1),
      duracao_s: r(j.t, 1),
      recuo_m: r(Math.max(0, j.recuo), 2),
      latencia_recuo_s: r(j.latencia, 2),
      deslocamento_m: posicional ? r(j.desloc, 2) : null,
      abaixou_m: posicional ? r(Math.max(0, j.abaixou), 2) : null,
      olhando: r(olhando, 2),
      agitacao: r(agitacao, 1),
      agitacao_base: r(j.base, 1),
      sobressalto: agitacao >= REACAO_SOBRESSALTO && (j.base === null || agitacao >= 2 * j.base),
      distancia_min_m: r(j.distMin, 2),
      desconforto: j.desconforto,
      reacao: recuou ? 'recuou' : (olhando < REACAO_OLHAR ? 'desviou' : 'permaneceu')
    };
    this.reacoesFeitas.push(resumo);
    this.el.emit('reacao', resumo, false);
  },

  /* o aparelho acompanha a posição da cabeça? (ver o cabeçalho) */
  temRastreioPosicional: function () {
    return this.alturaMax - this.alturaMin > RASTREIO_POSICIONAL;
  },

  /* as reações do nível, por tipo */
  resumoReacoes: function () {
    const porTipo = {};
    const media = function (lista) {
      const v = lista.filter(function (x) { return x !== null && x !== undefined; });
      return v.length ? +(v.reduce(function (a, b) { return a + b; }, 0) / v.length).toFixed(2) : null;
    };
    this.reacoesFeitas.forEach(function (r) {
      (porTipo[r.tipo] = porTipo[r.tipo] || []).push(r);
    });
    const saida = {};
    Object.keys(porTipo).forEach(function (tipo) {
      const l = porTipo[tipo];
      const recuaram = l.filter(function (r) { return r.reacao === 'recuou'; });
      saida[tipo] = {
        vezes: l.length,
        recuou: recuaram.length,
        desviou: l.filter(function (r) { return r.reacao === 'desviou'; }).length,
        permaneceu: l.filter(function (r) { return r.reacao === 'permaneceu'; }).length,
        sobressaltos: l.filter(function (r) { return r.sobressalto; }).length,
        recuo_medio_m: media(l.map(function (r) { return r.recuo_m; })),
        latencia_media_s: media(recuaram.map(function (r) { return r.latencia_recuo_s; })),
        olhando_medio: media(l.map(function (r) { return r.olhando; })),
        desconforto_medio: media(l.map(function (r) { return r.desconforto; }))
      };
    });
    return saida;
  },

  /* o que não cabe nas colunas da tabela "metricas": vai como o
     evento "resumo-do-nivel", sem exigir mudança no banco */
  resumoExtra: function () {
    const r = function (v, casas) { return +v.toFixed(casas); };
    return {
      tempo_de_costas: this.tempoComDistancia > 0 ? r(this.tempoDeCostas / this.tempoComDistancia, 3) : null,
      tempo_alem_do_nivel: this.tempoComDistancia > 0 && this.distanciaNivel
        ? r(this.tempoAlemDoNivel / this.tempoComDistancia, 3) : null,
      rastreio_posicional: this.temRastreioPosicional(),
      reacoes: this.resumoReacoes()
    };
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
