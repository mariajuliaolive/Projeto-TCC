/* =========================================================
   COMPORTAMENTOS — os animais vivos
   ---------------------------------------------------------
   Até aqui, um animal "andarilho" ia e voltava em linha reta
   entre dois pontos, como num trilho. Este arquivo dá a cada
   espécie um jeito próprio de se mover:

   barata   corre em arrancadas curtas, para, muda de rumo, e
            sobe pelas paredes, pela frente dos armários e pela
            bancada
   aranha   anda devagar pelo chão, pelas paredes e pelo teto,
            e às vezes desce do teto por um fio
   rato     passeia, para para farejar, muda de direção, às
            vezes corre, e entra embaixo dos móveis para sair
            em outro lugar
   sapo     pula: ajeita o corpo, agacha, salta e pousa, em
            intervalos que não dá para prever
   cobra    rasteja devagar, serpenteando

   CADA UM DO SEU JEITO

   Dois animais da mesma espécie não se movem igual: cada
   exemplar sorteia, ao nascer, o seu "jeito" (mais rápido ou
   mais lento, mais ou menos parado, mais ou menos curioso). O
   sorteio tem semente, então o mesmo nível monta sempre igual.

   NA DIREÇÃO DE QUEM OBSERVA

   De vez em quando (mais nos curiosos), o próximo destino de um
   animal no chão é um ponto na direção da pessoa, logo fora da
   distância do nível: ele vem vindo, e para ali.

   BOTE (Níveis 4 e 5)

   Se a pessoa encarar um animal no chão por alguns segundos
   (dados.js, nível.bote.observacao), ele dá um bote na direção
   dela: avança rápido, segura um instante e recua. Um por vez na
   cena, e cada animal no máximo a cada 15 s.

   PASSAGEM PERTO DO ROSTO (Níveis 4 e 5)

   A barata VOA: sai de onde está, atravessa o campo de visão a
   cerca de 35 cm dos olhos, de um lado para o outro (às vezes na
   diagonal), e pousa no chão do outro lado. A aranha anda pelo
   teto até um ponto à frente da pessoa e desce pelo fio, que vai
   correndo pelo teto: o corpo passa na altura dos olhos, de um
   lado para o outro, e sobe do outro lado. Quem decide quando é
   experiencia.js.

   Durante o bote e a passagem, o animal fica mais perto do que a
   distância do nível, de propósito. Ele é marcado (__foraDaRegra)
   para as medidas de distância não confundirem esses instantes
   com a pessoa indo até ele (ver metricas.js).

   EM TODOS OS NÍVEIS

   Todos os animais se movem em todos os níveis. O que muda de um
   nível para outro é:

   - a DISTÂNCIA DO NÍVEL (dados.js): um animal nunca chega mais
     perto da pessoa do que ela por conta própria. Se for a
     pessoa quem se aproxima, ele simplesmente segue com a vida
     dele — e procura destinos fora desse raio, como um bicho
     de verdade que evita gente;
   - o RITMO: nos níveis 1 e 2 os animais andam mais devagar e
     param por mais tempo;
   - a QUANTIDADE de animais.

   APARECER

   Quase nenhum animal "está lá esperando". Cada um pode começar
   oculto e APARECER num instante combinado (ver experiencia.js),
   vindo de um lugar do cenário: a aranha sai do armário ou desce
   do teto por um fio, o rato sai de baixo do sofá, a barata sai
   de trás da geladeira, o sapo vem pulando do fundo do quintal.
   O componente avisa com o evento "animal-apareceu", que as
   métricas usam para medir quanto tempo a pessoa leva para
   olhar para ele.

   SONS

   O componente não toca som nenhum: ele avisa, com o evento
   "vida-som", o que o animal acabou de fazer (começou a correr,
   pulou, pousou, parou). experiencia.js decide qual som isso
   produz em cada espécie.

   SUPERFÍCIES

   Para a barata andar na parede de verdade, e não ficar "colada"
   nela, cada cenário descreve suas superfícies — chão, paredes,
   teto, frente dos armários — como retângulos (ver cenarios.js).
   O animal anda em coordenadas do retângulo onde está e, ao
   chegar a uma borda ligada a outra superfície, passa para ela:
   do chão para a parede, da parede para o teto. O corpo gira
   suavemente na quina, de modo que a barriga fica sempre virada
   para a superfície.

   Depende de: A-Frame, animador.js.
   ========================================================= */

/* ---------------------------------------------------------
   COMO CADA ESPÉCIE SE MOVE

   anda          velocidade, em metros por segundo
   vira          quanto gira por segundo, em graus
   pausa         quanto fica parado entre um trecho e outro (s)
   trecho        distância de cada trecho, em metros
   zigue         quanto o rumo oscila enquanto anda
   paredes       se pode subir em outras superfícies
   outraSuperf.  chance de, no próximo trecho, ir para outra
                 superfície
   fio           (aranha) chance de descer do teto por um fio
   esconder      (rato) chance de ir para baixo de um móvel
   correr        (rato) chance de o trecho ser corrido

   chamado       chance de, ao parar, emitir o chamado da espécie
                 (o guincho do rato, o coaxar do sapo)
   alerta        (cobra) sibila quando a pessoa chega a menos
                 de (distância do nível + este valor), em metros
   bote          quanto o animal avança no bote, em metros

   Tudo devagar o bastante para não assustar: o objetivo é um
   animal vivo, não um animal que ataca.
   --------------------------------------------------------- */
const PERFIS_DE_VIDA = {
  barata: { anda: 0.5, vira: 320, pausa: [0.2, 1.4], trecho: [0.4, 1.8], zigue: 1.4,
            paredes: true, outraSuperficie: 0.5, bote: 0.35 },
  aranha: { anda: 0.3, vira: 140, pausa: [0.8, 3.5], trecho: [0.4, 2.0], zigue: 0.4,
            paredes: true, outraSuperficie: 0.45, fio: 0.5, bote: 0.3 },
  rato:   { anda: 0.5, vira: 220, pausa: [0.6, 3.5], trecho: [0.8, 3.0], zigue: 0.5,
            esconder: 0.2, correr: 0.35, chamado: 0.18, bote: 0.35 },
  sapo:   { pulo: true, distanciaPulo: [0.35, 0.9], alturaPulo: 0.22, pausa: [1.0, 5.0],
            chamado: 0.3, bote: 0.5 },
  cobra:  { anda: 0.16, vira: 40, pausa: [2.0, 6.0], trecho: [0.8, 2.5], zigue: 0.2,
            serpenteia: true, alerta: 0.8, bote: 0.55 }
};

/* o bote: quanto tempo avança, segura e recua (s) */
const BOTE_IDA = 0.2;
const BOTE_SEGURA = 0.4;
const BOTE_VOLTA = 0.8;
/* o olhar precisa estar a menos disto do animal (graus) para
   contar como "encarar" */
const BOTE_CONE = 15;
/* até que distância (no chão) encarar conta: o bote é uma reação
   a ser encarado, e não depende de a pessoa estar perto */
const BOTE_ALCANCE_DO_OLHAR = 4.5;

/* ---------------------------------------------------------
   SUPERFÍCIES

   Cada uma é um retângulo: um ponto de origem, dois eixos (u e
   v) e os limites em cada eixo. A normal — para onde a "barriga"
   do animal aponta para longe — é u × v, e cenarios.js escolhe
   u e v para que ela aponte para dentro do cômodo.

   Os limites são encolhidos pela metade do corpo do animal,
   para ele não atravessar a parede antes de virar a quina.
   --------------------------------------------------------- */
function vetor(lista) {
  return new AFRAME.THREE.Vector3(lista[0], lista[1], lista[2]);
}

function prepararSuperficies(definicoes, margem, especie) {
  const mapa = {};
  (definicoes || []).forEach(function (d) {
    /* sem espécie (null), vale qualquer superfície: é o caso de
       quem só quer saber onde fica um ponto */
    if (especie && d.especies && d.especies.indexOf(especie) === -1) {
      return;
    }
    const s = {
      id: d.id,
      o: vetor(d.origem),
      u: vetor(d.u).normalize(),
      v: vetor(d.v).normalize(),
      U0: d.u0, U1: d.u1, V0: d.v0, V1: d.v1,
      ligacoes: d.ligacoes || {},
      chao: Boolean(d.chao)
    };
    s.n = new AFRAME.THREE.Vector3().crossVectors(s.u, s.v).normalize();
    s.u0 = d.u0 + margem;
    s.u1 = d.u1 - margem;
    s.v0 = d.v0 + (d.semMargemV0 ? 0 : margem);
    s.v1 = d.v1 - margem;
    if (s.u0 > s.u1) { s.u0 = s.u1 = (d.u0 + d.u1) / 2; }
    if (s.v0 > s.v1) { s.v0 = s.v1 = (d.v0 + d.v1) / 2; }
    mapa[d.id] = s;
  });
  return mapa;
}

function pontoDaSuperficie(s, U, V, destino) {
  const p = destino || new AFRAME.THREE.Vector3();
  return p.copy(s.o).addScaledVector(s.u, U).addScaledVector(s.v, V);
}

/* Usado por experiencia.js para saber onde fica, no mundo, um
   ponto de entrada numa parede ou no teto. */
function pontoNaSuperficie(definicoes, id, U, V) {
  const d = (definicoes || []).find(function (s) { return s.id === id; });
  if (!d) {
    return null;
  }
  const s = prepararSuperficies([d], 0, null)[d.id];
  return pontoDaSuperficie(s, U, V);
}

function anguloEntre(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/* =========================================================
   O COMPONENTE "vida-animal"

   Fica na entidade .animal (a raiz) e controla, a cada quadro,
   a posição e a orientação dela. A configuração vem em
   el.__vida, preparada por experiencia.js, porque são objetos
   (superfícies, obstáculos) que não cabem num atributo de HTML.
   ========================================================= */
AFRAME.registerComponent('vida-animal', {

  init: function () {
    const c = this.el.__vida || {};
    this.c = c;
    this.perfil = PERFIS_DE_VIDA[c.especie] || PERFIS_DE_VIDA.rato;
    this.sorteia = c.sorteia || function (a, b) { return a + Math.random() * (b - a); };

    /* o jeito deste exemplar (ver o cabeçalho) */
    this.jeito = {
      velocidade: this.sorteia(0.75, 1.3),
      calma: this.sorteia(0.7, 1.5),
      curiosidade: this.sorteia(0.1, 0.5),
      zigue: this.sorteia(0.6, 1.6),
      salto: this.sorteia(0.8, 1.25)
    };
    this.margem = Math.max(c.tamanho * 0.5, 0.05);
    this.sups = prepararSuperficies(c.superficies, this.margem,
      this.perfil.paredes ? c.especie : '__so-chao__');

    /* sem descrição de superfícies, cria um chão com os limites
       antigos do cenário */
    if (!this.sups.chao) {
      const l = c.limites || { x: 2.4, zMin: -7.8 };
      this.sups = prepararSuperficies([{
        id: 'chao', chao: true, origem: [0, 0, 0], u: [1, 0, 0], v: [0, 0, -1],
        u0: -l.x, u1: l.x, v0: 0.6, v1: -l.zMin, semMargemV0: true
      }], this.margem, c.especie);
    }

    /* onde começa */
    let inicio = c.inicio;

    /* "comecarNaParede": numa parede ou no teto, num ponto
       qualquer. Dá à cena aranhas e baratas em lugares
       diferentes desde o primeiro instante, e não todas no
       chão esperando a vez de subir. */
    if (c.comecarNaParede) {
      const altas = Object.keys(this.sups).filter(function (id) {
        return !this.sups[id].chao;
      }, this);
      if (altas.length) {
        const s = this.sups[altas[Math.floor(this.sorteia(0, altas.length)) % altas.length]];
        inicio = { sup: s.id, u: this.sorteia(s.u0, s.u1), v: this.sorteia(s.v0, s.v1) };
      }
    }

    if (inicio && this.sups[inicio.sup]) {
      this.sup = this.sups[inicio.sup];
      this.U = inicio.u;
      this.V = inicio.v;
      this.h = this.sorteia(-Math.PI, Math.PI);
    } else {
      const p = this.el.object3D.position;
      this.sup = this.sups.chao;
      this.U = p.x;
      this.V = -p.z;
      /* de frente para quem entra, com alguma variação */
      this.h = -Math.PI / 2 + this.sorteia(-0.7, 0.7);
    }
    this.prenderNaSuperficie();

    /* o ritmo do nível (1 = normal) e o raio em volta da pessoa
       em que o animal não entra por conta própria */
    this.ritmo = c.ritmo || 1;
    this.raio = c.raioPessoa || 0;
    this.olho = new AFRAME.THREE.Vector3();

    /* quem começa oculto espera "aparecer()" */
    this.oculto = Boolean(c.oculto);
    this.ativo = !this.oculto && c.ativo !== false;
    if (this.oculto) {
      this.el.object3D.visible = false;
    }
    this.estado = 'parado';
    this.tempo = this.sorteia(0.3, 1.5);
    this.alvo = null;
    this.meta = null;
    this.fase = this.sorteia(0, 10);
    this.clipe = null;

    this.posicao = new AFRAME.THREE.Vector3();
    this.frente = new AFRAME.THREE.Vector3();
    this.lado = new AFRAME.THREE.Vector3();
    this.matriz = new AFRAME.THREE.Matrix4();
    this.qAlvo = new AFRAME.THREE.Quaternion();
    this.aux = new AFRAME.THREE.Vector3();
    this.qOlhar = new AFRAME.THREE.Quaternion();
    this.dirOlhar = new AFRAME.THREE.Vector3();
    this.paraEle = new AFRAME.THREE.Vector3();
    this.noMundo = new AFRAME.THREE.Vector3();
    this.olhado = 0;

    this.aplicarPose(1, true);
    this.trocarClipe('parado');
  },

  /* ---------------------------------------------------------
     APARECER — chamado por experiencia.js no instante combinado

     Três jeitos, conforme c.entrada:

     { tipo: 'fio' }          desce do teto por um fio (aranha)
     { tipo: 'andando',       sai andando de onde estava (de
       alvo: {u, v} }         dentro do armário, de baixo do sofá,
                              de trás da geladeira) até "alvo",
                              atravessando o móvel de onde sai
     { tipo: 'pulando',       vem pulando até "destino", no chão
       destino: {x, z} }      (sapo)
     --------------------------------------------------------- */
  aparecer: function () {
    if (!this.oculto) {
      return;
    }
    this.oculto = false;
    this.ativo = true;
    this.el.object3D.visible = true;
    const entrada = this.c.entrada || {};

    if (entrada.tipo === 'fio' && this.perfil.fio) {
      this.comecarFio();
    } else if (entrada.tipo === 'andando' && entrada.alvo) {
      this.alvo = { u: entrada.alvo.u, v: entrada.alvo.v };
      this.entrando = true;
      this.correndo = this.c.especie === 'barata' || this.c.especie === 'rato';
      this.estado = 'andando';
      this.trocarClipe(this.correndo ? 'correr' : 'movendo');
      this.avisarSom(this.correndo ? 'corrida' : 'passos');
    } else if (entrada.tipo === 'pulando' && entrada.destino) {
      this.destino = entrada.destino;
      this.estado = 'parado';
      this.tempo = 0;
    } else {
      this.estado = 'parado';
      this.tempo = this.sorteia(0.2, 0.8);
    }

    this.el.emit('animal-apareceu', { entrada: entrada.tipo || 'surgiu' }, false);
  },

  /* O que o animal acabou de fazer, para quem cuida do som. */
  avisarSom: function (tipo) {
    if (this.el.object3D.visible) {
      this.el.emit('vida-som', { tipo: tipo }, false);
    }
  },

  /* ---------------------------------------------------------
     A DISTÂNCIA DO NÍVEL

     Distância no plano do chão entre um ponto e a cabeça da
     pessoa — a mesma conta das métricas (metricas.js), para
     que "o animal não chega mais perto do que a distância do
     nível" e "a pessoa chegou a X m" falem da mesma coisa.
     --------------------------------------------------------- */
  distanciaDaPessoa: function (ponto) {
    const camera = this.el.sceneEl.camera;
    if (!camera) {
      return Infinity;
    }
    camera.getWorldPosition(this.olho);
    return Math.hypot(ponto.x - this.olho.x, ponto.z - this.olho.z);
  },

  longeDaPessoa: function (ponto) {
    return !this.raio || this.distanciaDaPessoa(ponto) >= this.raio;
  },

  prenderNaSuperficie: function () {
    const s = this.sup;
    this.U = Math.max(s.u0, Math.min(s.u1, this.U));
    this.V = Math.max(s.v0, Math.min(s.v1, this.V));
  },

  /* ---------------------------------------------------------
     ANIMAÇÃO DO MODELO
     Só troca quando muda: trocar a cada quadro reiniciaria a
     animação o tempo todo.
     --------------------------------------------------------- */
  trocarClipe: function (qual) {
    const animador = this.c.modelo && this.c.modelo.components.animador;
    const clipes = this.c.clipes || {};
    const nome = clipes[qual] || clipes.parado;
    if (!animador || !nome || this.clipe === nome) {
      return;
    }
    this.clipe = nome;
    this.c.modelo.setAttribute('animador', 'clipe', nome);
  },

  /* =========================================================
     ESCOLHER PARA ONDE IR
     ========================================================= */
  dentroDeObstaculo: function (x, z) {
    const folga = this.c.tamanho * 0.3;
    return (this.c.obstaculos || []).some(function (o) {
      return Math.hypot(o.x - x, o.z - z) < o.raio + folga;
    });
  },

  /* Um destino na direção da pessoa, logo fora da distância do
     nível, com um pequeno desvio para o lado. Só no chão. */
  alvoNaDirecaoDaPessoa: function () {
    const s = this.sup;
    const camera = this.el.sceneEl.camera;
    if (!s.chao || !this.raio || !camera) {
      return false;
    }
    camera.getWorldPosition(this.olho);
    const aqui = pontoDaSuperficie(s, this.U, this.V, this.posicao);
    let dx = aqui.x - this.olho.x;
    let dz = aqui.z - this.olho.z;
    const d = Math.hypot(dx, dz);
    const parar = this.raio + this.sorteia(0.1, 0.45);
    if (d - parar < 0.3) {
      return false;   // já está perto: não há o que vir
    }
    dx /= d;
    dz /= d;
    const desvio = this.sorteia(-0.35, 0.35);
    const x = this.olho.x + dx * parar - dz * desvio;
    const z = this.olho.z + dz * parar + dx * desvio;
    if (this.dentroDeObstaculo(x, z)) {
      return false;
    }
    this.aux.set(x, 0, z).sub(s.o);
    const u = Math.max(s.u0, Math.min(s.u1, this.aux.dot(s.u)));
    const v = Math.max(s.v0, Math.min(s.v1, this.aux.dot(s.v)));
    this.alvo = { u: u, v: v };
    return true;
  },

  escolherAlvo: function () {
    const p = this.perfil;
    const s = this.sup;
    this.meta = null;

    /* às vezes, vir na direção de quem observa */
    if (this.sorteia(0, 1) < this.jeito.curiosidade && this.alvoNaDirecaoDaPessoa()) {
      return;
    }

    /* outra superfície: mira um ponto além da borda que leva a
       ela, para atravessar a quina andando */
    const ligacoes = Object.keys(s.ligacoes).filter(function (lado) {
      return this.sups[s.ligacoes[lado]];
    }, this);
    if (p.paredes && ligacoes.length && this.sorteia(0, 1) < p.outraSuperficie) {
      const lado = ligacoes[Math.floor(this.sorteia(0, ligacoes.length)) % ligacoes.length];
      const alem = 0.4;
      let u = this.sorteia(s.u0, s.u1);
      let v = this.sorteia(s.v0, s.v1);
      if (lado === 'u0') { u = s.u0 - alem; }
      if (lado === 'u1') { u = s.u1 + alem; }
      if (lado === 'v0') { v = s.v0 - alem; }
      if (lado === 'v1') { v = s.v1 + alem; }
      this.alvo = { u: u, v: v };
      return;
    }

    /* um ponto na superfície atual, longe de obstáculos e fora
       do raio da pessoa. Se nenhum servir, fica com o que está
       mais longe dela — assim, quem foi alcançado pela pessoa
       se afasta, em vez de ficar travado. */
    let reserva = null;
    let maisLonge = -1;
    for (let tentativa = 0; tentativa < 16; tentativa++) {
      const angulo = this.sorteia(-Math.PI, Math.PI);
      const distancia = this.sorteia(p.trecho[0], p.trecho[1]);
      const u = Math.max(s.u0, Math.min(s.u1, this.U + Math.cos(angulo) * distancia));
      const v = Math.max(s.v0, Math.min(s.v1, this.V + Math.sin(angulo) * distancia));
      const w = pontoDaSuperficie(s, u, v, this.aux);
      if (s.chao && this.dentroDeObstaculo(w.x, w.z)) {
        continue;
      }
      const d = this.distanciaDaPessoa(w);
      if (!this.raio || d >= this.raio) {
        this.alvo = { u: u, v: v };
        return;
      }
      if (d > maisLonge) {
        maisLonge = d;
        reserva = { u: u, v: v };
      }
    }
    this.alvo = reserva || { u: this.U, v: this.V };
  },

  /* =========================================================
     A CADA QUADRO
     ========================================================= */
  tick: function (tempo, intervalo) {
    if (!this.ativo) {
      return;
    }
    const dt = Math.min(intervalo || 16, 60) / 1000;

    if (this.c.bote) {
      /* o tempo de olhar é o tempo de verdade: o dt acima é
         limitado a 60 ms para o movimento não dar saltos, e num
         aparelho lento isso faria os 5 s de observação durarem
         muito mais */
      this.vigiarOlhar(Math.min(intervalo || 16, 250) / 1000);
    }

    switch (this.estado) {
      case 'parado':      this.ficarParado(dt); break;
      case 'andando':     this.andar(dt); break;
      case 'escondido':   this.ficarEscondido(dt); break;
      case 'descendo':
      case 'pendurada':
      case 'subindo':     this.pendurarNoFio(dt); break;
      case 'ajeitando':
      case 'agachando':
      case 'pulando':
      case 'pousando':    this.pular(dt); break;
      case 'bote':        this.darBote(dt); break;
      case 'voando':      this.voar(dt); break;
      case 'pendulo':     this.atravessarNoFio(dt); break;
    }

    const noAr = ['descendo', 'pendurada', 'subindo', 'voando', 'pendulo'];
    if (noAr.indexOf(this.estado) === -1) {
      this.aplicarPose(dt, false);
    }

    /* a cobra sibila quando a pessoa se aproxima — de novo só
       depois de um intervalo, para não virar um chiado contínuo */
    if (this.perfil.alerta) {
      this.esperaAlerta = (this.esperaAlerta || 0) - dt;
      if (this.esperaAlerta <= 0
          && this.distanciaDaPessoa(this.el.object3D.position) < this.raio + this.perfil.alerta) {
        this.avisarSom('alerta');
        this.esperaAlerta = this.sorteia(8, 14);
      }
    }
  },

  ficarParado: function (dt) {
    this.tempo -= dt;
    if (this.tempo > 0) {
      return;
    }
    const p = this.perfil;

    if (p.pulo) {
      this.comecarPulo();
      return;
    }

    if (p.fio && this.sup.id === 'teto' && this.sorteia(0, 1) < p.fio) {
      this.comecarFio();
      return;
    }

    const pontos = (this.c.pontos || []).filter(function (ponto) {
      return this.longeDaPessoa(ponto);
    }, this);
    if (p.esconder && pontos.length && this.sorteia(0, 1) < p.esconder) {
      const ponto = pontos[Math.floor(this.sorteia(0, pontos.length)) % pontos.length];
      this.alvo = { u: ponto.x, v: -ponto.z };
      this.vaiSeEsconder = true;
    } else {
      this.vaiSeEsconder = false;
      this.escolherAlvo();
    }

    /* no ritmo mais calmo dos primeiros níveis, corre-se menos */
    this.correndo = Boolean(p.correr) && this.sorteia(0, 1) < p.correr * this.ritmo;
    this.estado = 'andando';
    this.trocarClipe(this.correndo ? 'correr' : 'movendo');

    /* a barata faz barulho de patas a cada arrancada; o rato, só
       quando corre; a cobra, um farfalhar nas folhas ao sair */
    if (this.c.especie === 'barata' || this.correndo) {
      this.avisarSom('corrida');
    } else if (this.c.especie === 'cobra') {
      this.avisarSom('passos');
    }
  },

  /* ---------------------------------------------------------
     ANDAR: vira na direção do alvo, no máximo "vira" graus por
     segundo, e avança mais devagar quando precisa virar muito —
     como um bicho de verdade, que não anda de lado.
     --------------------------------------------------------- */
  andar: function (dt) {
    const p = this.perfil;
    const du = this.alvo.u - this.U;
    const dv = this.alvo.v - this.V;
    const distancia = Math.hypot(du, dv);

    if (distancia < 0.04) {
      this.chegou();
      return;
    }

    const desejado = Math.atan2(dv, du);
    const diferenca = anguloEntre(desejado - this.h);
    const maxGiro = (p.vira * Math.PI / 180) * dt;
    this.h += Math.max(-maxGiro, Math.min(maxGiro, diferenca));

    /* o rumo oscila um pouco: ninguém anda em linha de régua */
    this.fase += dt;
    const zigue = p.serpenteia
      ? Math.sin(this.fase * 1.6) * 0.9
      : Math.sin(this.fase * 3.1) * Math.sin(this.fase * 1.3);
    this.h += zigue * (p.zigue || 0) * this.jeito.zigue * dt;

    let velocidade = p.anda * (this.correndo ? 2.0 : 1) * (0.6 + 0.4 * this.ritmo)
      * this.jeito.velocidade * (this.vaiPassar ? 2 : 1);

    /* a caminho da descida pelo fio: se em 15 s não chegou (a
       pessoa andou, o caminho é longo), desiste e segue a vida */
    if (this.vaiPassar) {
      this.vaiPassar.indo = (this.vaiPassar.indo || 0) + dt;
      if (this.vaiPassar.indo > 15) {
        this.vaiPassar = null;
        this.el.emit('animal-passagem', { fase: 'desistiu', tipo: 'fio' }, false);
        this.parar(0.5, 1.5);
        return;
      }
    }
    velocidade *= Math.max(0.15, Math.cos(diferenca));
    const passo = Math.min(distancia, velocidade * dt);

    const novoU = this.U + Math.cos(this.h) * passo;
    const novoV = this.V + Math.sin(this.h) * passo;
    const novo = pontoDaSuperficie(this.sup, novoU, novoV, this.aux);

    /* Quem está saindo do esconderijo atravessa o móvel de onde
       sai (o armário, o sofá). Os demais desviam. */
    if (!this.entrando) {
      /* esbarrou num móvel? para e escolhe outro rumo */
      if (this.sup.chao && !this.vaiSeEsconder && this.dentroDeObstaculo(novo.x, novo.z)) {
        this.parar(0.2, 0.7);
        return;
      }

      /* ia entrar no raio da pessoa? para e escolhe outro rumo.
         Só conta se o passo APROXIMA: se a pessoa veio até o
         animal, ele pode seguir se afastando. */
      if (this.raio && !this.vaiPassar) {
        const depois = this.distanciaDaPessoa(novo);
        if (depois < this.raio) {
          pontoDaSuperficie(this.sup, this.U, this.V, this.posicao);
          if (depois < this.distanciaDaPessoa(this.posicao)) {
            this.parar(0.3, 1.0);
            return;
          }
        }
      }
    }

    this.U = novoU;
    this.V = novoV;
    this.verificarBordas();
  },

  /* para por um instante, sem som nem chamado */
  parar: function (minimo, maximo) {
    this.estado = 'parado';
    this.tempo = this.sorteia(minimo, maximo);
    this.trocarClipe('parado');
  },

  chegou: function () {
    this.entrando = false;
    if (this.vaiPassar) {
      this.comecarPendulo();
      return;
    }
    if (this.vaiSeEsconder) {
      this.vaiSeEsconder = false;
      this.estado = 'escondido';
      this.tempo = this.sorteia(3, 8);
      this.el.object3D.visible = false;
      return;
    }
    this.estado = 'parado';
    const p = this.perfil;
    /* no ritmo calmo, as pausas são mais longas */
    this.tempo = this.sorteia(p.pausa[0], p.pausa[1]) * this.jeito.calma / this.ritmo;
    this.trocarClipe('parado');
    if (p.chamado && this.sorteia(0, 1) < p.chamado) {
      this.avisarSom('chamado');
    }
  },

  /* ---------------------------------------------------------
     BORDAS: atravessa para a superfície ligada, ou para e
     volta, se a borda é uma parede sem passagem.
     --------------------------------------------------------- */
  verificarBordas: function () {
    const s = this.sup;
    let lado = null;
    if (this.U < s.u0) { lado = 'u0'; }
    else if (this.U > s.u1) { lado = 'u1'; }
    else if (this.V < s.v0) { lado = 'v0'; }
    else if (this.V > s.v1) { lado = 'v1'; }
    if (!lado) {
      return;
    }

    const destino = this.sups[s.ligacoes[lado]];
    if (this.perfil.paredes && destino) {
      this.atravessar(destino);
      return;
    }

    this.prenderNaSuperficie();
    this.estado = 'parado';
    this.tempo = this.sorteia(0.2, 0.8);
    this.trocarClipe('parado');
  },

  atravessar: function (destino) {
    const origem = this.sup;
    this.prenderNaSuperficie();
    const ponto = pontoDaSuperficie(origem, this.U, this.V, new AFRAME.THREE.Vector3());
    const frente = new AFRAME.THREE.Vector3()
      .addScaledVector(origem.u, Math.cos(this.h))
      .addScaledVector(origem.v, Math.sin(this.h));

    const relativo = ponto.sub(destino.o);
    let U = relativo.dot(destino.u);
    let V = relativo.dot(destino.v);

    /* por qual borda do destino se está entrando */
    const distancias = {
      u0: Math.abs(U - destino.U0), u1: Math.abs(U - destino.U1),
      v0: Math.abs(V - destino.V0), v1: Math.abs(V - destino.V1)
    };
    /* só valem as bordas do destino que levam de volta à origem;
       perto de uma ponta, a borda mais próxima pode ser outra */
    let candidatas = Object.keys(distancias).filter(function (e) {
      return destino.ligacoes[e] === origem.id;
    });
    if (!candidatas.length) {
      candidatas = Object.keys(distancias);
    }
    const borda = candidatas.reduce(function (a, b) {
      return distancias[a] <= distancias[b] ? a : b;
    });
    const paraDentro = {
      u0: destino.u.clone(), u1: destino.u.clone().negate(),
      v0: destino.v.clone(), v1: destino.v.clone().negate()
    }[borda];
    const aoLongo = (borda === 'u0' || borda === 'u1') ? destino.v : destino.u;

    const a = Math.max(-0.95, Math.min(0.95, frente.dot(aoLongo)));
    const novaFrente = aoLongo.clone().multiplyScalar(a)
      .addScaledVector(paraDentro, Math.sqrt(1 - a * a));

    this.sup = destino;
    this.U = U;
    this.V = V;
    this.prenderNaSuperficie();
    this.h = Math.atan2(novaFrente.dot(destino.v), novaFrente.dot(destino.u));

    /* segue andando um pouco na superfície nova */
    this.alvo = {
      u: Math.max(destino.u0, Math.min(destino.u1, this.U + Math.cos(this.h) * 0.6)),
      v: Math.max(destino.v0, Math.min(destino.v1, this.V + Math.sin(this.h) * 0.6))
    };
  },

  /* ---------------------------------------------------------
     RATO: embaixo do móvel
     --------------------------------------------------------- */
  ficarEscondido: function (dt) {
    this.tempo -= dt;
    if (this.tempo > 0) {
      return;
    }
    /* sai por outro esconderijo, longe da pessoa */
    let pontos = (this.c.pontos || []).filter(function (ponto) {
      return this.longeDaPessoa(ponto);
    }, this);
    if (!pontos.length) {
      pontos = this.c.pontos || [];
    }
    if (pontos.length) {
      const ponto = pontos[Math.floor(this.sorteia(0, pontos.length)) % pontos.length];
      this.U = ponto.x * 0.85;
      this.V = -ponto.z;
      this.prenderNaSuperficie();
      this.h = this.sorteia(-Math.PI, Math.PI);
      this.aplicarPose(1, true);
    }
    this.el.object3D.visible = true;
    this.estado = 'parado';
    this.tempo = this.sorteia(0.5, 1.5);
    this.trocarClipe('parado');
  },

  /* ---------------------------------------------------------
     ARANHA: desce do teto por um fio, fica balançando e sobe
     --------------------------------------------------------- */
  comecarFio: function () {
    const ponto = pontoDaSuperficie(this.sup, this.U, this.V, new AFRAME.THREE.Vector3());
    this.ancora = ponto;
    this.descida = 0;
    this.descidaMaxima = ponto.y - this.sorteia(1.1, 1.8);
    this.estado = 'descendo';
    this.trocarClipe('parado');
    this.garantirFio();
  },

  garantirFio: function () {
    if (!this.fio) {
      this.fio = document.createElement('a-cylinder');
      this.fio.setAttribute('radius', 0.0035);
      this.fio.setAttribute('segments-radial', 4);
      this.fio.setAttribute('material', 'color: #F2F2F2; opacity: 0.55; transparent: true; shader: flat');
      this.el.parentNode.appendChild(this.fio);
    }
    this.fio.object3D.visible = true;
  },

  pendurarNoFio: function (dt) {
    if (this.estado === 'descendo') {
      this.descida += 0.22 * dt;
      if (this.descida >= this.descidaMaxima) {
        this.descida = this.descidaMaxima;
        this.estado = 'pendurada';
        this.tempo = this.sorteia(2.5, 6);
      }
    } else if (this.estado === 'pendurada') {
      this.tempo -= dt;
      if (this.tempo <= 0) {
        this.estado = 'subindo';
      }
    } else {
      this.descida -= 0.18 * dt;
      if (this.descida <= 0) {
        this.descida = 0;
        this.fio.object3D.visible = false;
        this.estado = 'parado';
        this.tempo = this.sorteia(1, 3);
        this.aplicarPose(1, true);
        return;
      }
    }

    this.posarNoFio(dt);
  },

  /* O corpo pende de cabeça para baixo, com as costas para quem
     observa, e balança de leve; o fio vai da âncora até ele.
     Usa this.ancora e this.descida. */
  posarNoFio: function (dt) {
    this.fase += dt;
    const balanco = Math.sin(this.fase * 1.7) * 0.025 * this.descida;
    const p = this.posicao.copy(this.ancora);
    p.y -= this.descida;
    p.x += balanco;
    this.el.object3D.position.copy(p);

    const camera = this.el.sceneEl.camera;
    const olho = this.aux;
    if (camera) {
      camera.getWorldPosition(olho);
    } else {
      olho.set(0, 1.6, 0);
    }
    const costas = new AFRAME.THREE.Vector3(olho.x - p.x, 0, olho.z - p.z).normalize();
    const frente = this.frente.set(0, -1, 0);
    this.lado.crossVectors(costas, frente);
    this.matriz.makeBasis(this.lado, costas, frente);
    this.qAlvo.setFromRotationMatrix(this.matriz);
    this.el.object3D.quaternion.slerp(this.qAlvo, 1 - Math.exp(-dt * 6));

    /* o fio vai da âncora até as costas */
    const comprimento = Math.max(this.descida, 0.001);
    this.fio.object3D.position.set(this.ancora.x + balanco / 2, this.ancora.y - comprimento / 2, this.ancora.z);
    this.fio.object3D.scale.set(1, comprimento, 1);
  },

  /* ---------------------------------------------------------
     SAPO: ajeita, agacha, pula, pousa
     --------------------------------------------------------- */
  comecarPulo: function () {
    const p = this.perfil;
    const s = this.sup;
    const tamanho = this.c.tamanho;

    /* Vindo de longe, o sapo pula NA DIREÇÃO do destino (com
       alguma variação). Ao chegar perto dele, passa a pular
       para onde quiser. */
    let rumoBase = this.h;
    if (this.destino) {
      const du = this.destino.x - this.U;
      const dv = -this.destino.z - this.V;
      if (Math.hypot(du, dv) < 0.5) {
        this.destino = null;
      } else {
        rumoBase = Math.atan2(dv, du);
      }
    }
    const abertura = this.destino ? 0.45 : 1.1;

    /* procura um rumo em que o pulo caiba */
    for (let tentativa = 0; tentativa < 12; tentativa++) {
      const rumo = rumoBase + this.sorteia(-abertura, abertura);
      const distancia = this.sorteia(p.distanciaPulo[0], p.distanciaPulo[1]) * (tamanho / 0.3)
        * (this.destino ? 1.25 : 1) * this.jeito.salto;
      const u = this.U + Math.cos(rumo) * distancia;
      const v = this.V + Math.sin(rumo) * distancia;

      if (u < s.u0 || u > s.u1 || v < s.v0 || v > s.v1) {
        continue;
      }
      const w = pontoDaSuperficie(s, u, v, this.aux);
      if (this.dentroDeObstaculo(w.x, w.z)) {
        continue;
      }
      /* não pousa dentro do raio da pessoa */
      if (!this.longeDaPessoa(w)) {
        this.destino = null;
        continue;
      }
      this.pulo = { de: { u: this.U, v: this.V }, para: { u: u, v: v }, rumo: rumo,
                    altura: p.alturaPulo * (tamanho / 0.3) * (0.7 + distancia) };
      this.rumoInicial = this.h;
      this.estado = 'ajeitando';
      this.tempo = 0;
      return;
    }

    /* nenhum pulo cabe: vira um pouco e espera */
    this.h += this.sorteia(-1.5, 1.5);
    this.tempo = this.sorteia(0.5, 1.5);
    if (this.destino) {
      this.destino = null;
    }
  },

  pular: function (dt) {
    const giro = this.c.giro && this.c.giro.object3D;
    this.tempo += dt;

    if (this.estado === 'ajeitando') {
      /* gira o corpo para o rumo do pulo, em pequenos ajustes */
      const t = Math.min(this.tempo / 0.45, 1);
      this.h = this.rumoInicial + anguloEntre(this.pulo.rumo - this.rumoInicial) * t;
      if (t >= 1) { this.estado = 'agachando'; this.tempo = 0; }
      return;
    }

    if (this.estado === 'agachando') {
      const t = Math.min(this.tempo / 0.2, 1);
      if (giro) { giro.scale.set(1 + 0.08 * t, 1 - 0.18 * t, 1 + 0.08 * t); }
      if (t >= 1) {
        this.estado = 'pulando';
        this.tempo = 0;
        const animador = this.c.modelo && this.c.modelo.components.animador;
        if (animador && this.c.clipes && this.c.clipes.pulo) {
          animador.tocarUmaVez(this.c.clipes.pulo);
        }
        this.avisarSom('pulo');
      }
      return;
    }

    if (this.estado === 'pulando') {
      const duracao = 0.42 + this.pulo.altura * 0.6;
      const t = Math.min(this.tempo / duracao, 1);
      this.U = this.pulo.de.u + (this.pulo.para.u - this.pulo.de.u) * t;
      this.V = this.pulo.de.v + (this.pulo.para.v - this.pulo.de.v) * t;
      this.elevacao = this.pulo.altura * 4 * t * (1 - t);
      if (giro) { giro.scale.set(0.96, 1.08, 0.96); }
      if (t >= 1) {
        this.estado = 'pousando';
        this.tempo = 0;
        this.elevacao = 0;
        this.avisarSom('pouso');
      }
      return;
    }

    /* pousando */
    const t = Math.min(this.tempo / 0.16, 1);
    if (giro) { giro.scale.set(1 + 0.06 * (1 - t), 1 - 0.12 * (1 - t), 1 + 0.06 * (1 - t)); }
    if (t >= 1) {
      if (giro) { giro.scale.set(1, 1, 1); }
      this.estado = 'parado';
      /* Vindo de longe, emenda os pulos com pausas curtas, como
         quem está indo a algum lugar. Depois, às vezes emenda
         outro pulo; às vezes para e coaxa. */
      const p = this.perfil;
      if (this.destino) {
        this.tempo = this.sorteia(0.3, 0.9);
      } else if (this.sorteia(0, 1) < 0.25) {
        this.tempo = this.sorteia(0.25, 0.6);
      } else {
        this.tempo = this.sorteia(p.pausa[0], p.pausa[1]) * this.jeito.calma / this.ritmo;
        if (p.chamado && this.sorteia(0, 1) < p.chamado) {
          this.avisarSom('chamado');
        }
      }
    }
  },

  /* =========================================================
     BOTE (Níveis 4 e 5)
     ========================================================= */

  /* Conta há quanto tempo a pessoa está encarando este animal. Só
     vale para quem está no chão, andando ou parado, e não no
     meio de outra coisa (saindo do esconderijo, indo se esconder,
     indo passar perto do rosto). Desviar o olhar zera a conta
     aos poucos. */
  vigiarOlhar: function (dt) {
    const pode = this.el.object3D.visible && this.sup.chao && !this.entrando
      && !this.vaiSeEsconder && !this.vaiPassar
      && (this.estado === 'parado' || this.estado === 'andando');
    const camera = this.el.sceneEl.camera;
    if (!pode || !camera) {
      this.olhado = 0;
      return;
    }
    camera.getWorldPosition(this.olho);
    camera.getWorldQuaternion(this.qOlhar);
    this.dirOlhar.set(0, 0, -1).applyQuaternion(this.qOlhar);
    this.el.object3D.getWorldPosition(this.noMundo);
    this.paraEle.subVectors(this.noMundo, this.olho).normalize();
    const planar = Math.hypot(this.noMundo.x - this.olho.x, this.noMundo.z - this.olho.z);
    const encarando = this.dirOlhar.dot(this.paraEle) > Math.cos(BOTE_CONE * Math.PI / 180)
      && planar < BOTE_ALCANCE_DO_OLHAR;

    this.olhado = encarando ? this.olhado + dt : Math.max(0, this.olhado - dt * 2);

    const agora = performance.now();
    const cena = this.el.sceneEl;
    if (this.olhado >= this.c.bote
        && agora - (cena.__ultimoBote || -Infinity) > 8000
        && agora - (this.ultimoBote || -Infinity) > 15000) {
      this.comecarBote(planar);
    }
  },

  comecarBote: function (distanciaAntes) {
    const s = this.sup;
    this.aux.copy(this.olho).sub(s.o);
    const du = this.aux.dot(s.u) - this.U;
    const dv = this.aux.dot(s.v) - this.V;
    const ate = Math.hypot(du, dv);
    /* nunca até a pessoa: para a 30 cm dela */
    const alcance = Math.min(this.perfil.bote || 0.35, ate - 0.3);
    this.olhado = 0;
    if (alcance < 0.08) {
      return;
    }
    const agora = performance.now();
    this.el.sceneEl.__ultimoBote = agora;
    this.ultimoBote = agora;

    this.bote = { de: { u: this.U, v: this.V }, rumo: Math.atan2(dv, du), alcance: alcance,
                  t: 0, menor: distanciaAntes };
    this.h = this.bote.rumo;
    this.estado = 'bote';
    this.el.__foraDaRegra = true;

    const animador = this.c.modelo && this.c.modelo.components.animador;
    if (animador && this.c.clipes && this.c.clipes.ataque) {
      animador.tocarUmaVez(this.c.clipes.ataque);
    }
    this.avisarSom('bote');
    this.el.emit('animal-bote', { fase: 'inicio', distancia: +distanciaAntes.toFixed(2) }, false);
  },

  /* avança rápido, segura, recua devagar */
  darBote: function (dt) {
    const b = this.bote;
    b.t += dt;
    let k;
    if (b.t < BOTE_IDA) {
      const x = b.t / BOTE_IDA;
      k = 1 - (1 - x) * (1 - x);
    } else if (b.t < BOTE_IDA + BOTE_SEGURA) {
      k = 1;
    } else if (b.t < BOTE_IDA + BOTE_SEGURA + BOTE_VOLTA) {
      const x = (b.t - BOTE_IDA - BOTE_SEGURA) / BOTE_VOLTA;
      k = 1 - x * x * (3 - 2 * x);
    } else {
      this.U = b.de.u;
      this.V = b.de.v;
      this.elevacao = 0;
      this.el.__foraDaRegra = false;
      this.parar(1.0, 2.5);
      this.el.emit('animal-bote', { fase: 'fim', menor: +b.menor.toFixed(2) }, false);
      this.bote = null;
      return;
    }
    this.U = b.de.u + Math.cos(b.rumo) * b.alcance * k;
    this.V = b.de.v + Math.sin(b.rumo) * b.alcance * k;
    /* o sapo salta no bote; os outros avançam rente ao chão */
    this.elevacao = (this.perfil.pulo && b.t < BOTE_IDA)
      ? Math.sin(Math.PI * b.t / BOTE_IDA) * 0.12 : 0;
    const d = this.distanciaDaPessoa(pontoDaSuperficie(this.sup, this.U, this.V, this.posicao));
    b.menor = Math.min(b.menor, d);
  },

  /* =========================================================
     PASSAGEM PERTO DO ROSTO (Níveis 4 e 5)

     Chamada por experiencia.js. Devolve false quando este animal
     não pode passar agora (está saindo de um esconderijo, no
     meio de um bote, ou é uma aranha fora do teto).
     ========================================================= */
  /* está no meio de uma passagem (ou indo para ela)? */
  emPassagem: function () {
    return Boolean(this.vaiPassar) || this.estado === 'voando' || this.estado === 'pendulo';
  },

  podePassar: function () {
    return this.ativo && !this.oculto && this.el.object3D.visible
      && (this.estado === 'parado' || this.estado === 'andando')
      && !this.entrando && !this.vaiSeEsconder && !this.vaiPassar;
  },

  passarPeloRosto: function () {
    if (!this.podePassar()) {
      return false;
    }
    if (this.c.especie === 'barata') {
      return this.comecarVoo();
    }
    if (this.c.especie === 'aranha') {
      return this.irParaOFio();
    }
    return false;
  },

  /* a câmera: posição, frente, direita e cima */
  eixosDaCamera: function () {
    const camera = this.el.sceneEl.camera;
    if (!camera) {
      return null;
    }
    const T = AFRAME.THREE;
    const C = new T.Vector3();
    const q = new T.Quaternion();
    camera.getWorldPosition(C);
    camera.getWorldQuaternion(q);
    const F = new T.Vector3(0, 0, -1).applyQuaternion(q);
    const R = new T.Vector3(1, 0, 0).applyQuaternion(q);
    const Up = new T.Vector3(0, 1, 0).applyQuaternion(q);
    let Fh = new T.Vector3(F.x, 0, F.z);
    if (Fh.lengthSq() < 1e-4) {
      Fh = new T.Vector3(-Up.x, 0, -Up.z);   // olhando para o chão
    }
    Fh.normalize();
    const Rh = new T.Vector3(-Fh.z, 0, Fh.x);
    return { C: C, F: F, R: R, Up: Up, Fh: Fh, Rh: Rh };
  },

  /* ---------- a barata voa ----------

     Um caminho suave (curva de Catmull-Rom) por cinco pontos:
     de onde ela está, para um lado do campo de visão, à frente
     dos olhos (a 36 cm), para o outro lado, e até um ponto do
     chão do outro lado, fora da distância do nível. O lado e a
     inclinação da travessia são sorteados: às vezes da esquerda
     para a direita, às vezes ao contrário, às vezes na
     diagonal. */
  comecarVoo: function () {
    const T = AFRAME.THREE;
    const e = this.eixosDaCamera();
    if (!e) {
      return false;
    }
    const angulo = this.sorteia(-0.8, 0.8) + (this.sorteia(0, 1) < 0.5 ? 0 : Math.PI);
    const dir = e.R.clone().multiplyScalar(Math.cos(angulo)).addScaledVector(e.Up, Math.sin(angulo));
    const centro = e.C.clone().addScaledVector(e.F, 0.36);
    const A = centro.clone().addScaledVector(dir, -0.9).addScaledVector(e.F, 0.35);
    const B = centro.clone().addScaledVector(dir, 0.9).addScaledVector(e.F, 0.15);

    let lado = new T.Vector3(dir.x, 0, dir.z);
    if (lado.lengthSq() < 1e-3) {
      lado = e.Rh.clone();
    }
    lado.normalize();

    const chao = this.sups.chao;
    let pouso = null;
    for (let tentativa = 0; tentativa < 14 && !pouso; tentativa++) {
      const longe = Math.max(this.raio + 0.4, 1.0) + this.sorteia(0, 1.2);
      const giro = this.sorteia(-0.7, 0.7);
      const d = lado.clone().multiplyScalar(Math.cos(giro)).addScaledVector(e.Fh, Math.sin(giro) + 0.3)
        .normalize();
      const x = e.C.x + d.x * longe;
      const z = e.C.z + d.z * longe;
      this.aux.set(x, 0, z).sub(chao.o);
      const u = this.aux.dot(chao.u);
      const v = this.aux.dot(chao.v);
      if (u >= chao.u0 && u <= chao.u1 && v >= chao.v0 && v <= chao.v1 && !this.dentroDeObstaculo(x, z)) {
        pouso = { x: x, z: z, u: u, v: v };
      }
    }
    if (!pouso) {
      return false;
    }

    const inicio = this.el.object3D.position.clone().addScaledVector(this.sup.n, 0.12);
    this.curva = new T.CatmullRomCurve3([
      this.el.object3D.position.clone(), inicio, A, centro, B,
      new T.Vector3(pouso.x, 0.25, pouso.z), new T.Vector3(pouso.x, 0.002, pouso.z)
    ], false, 'centripetal');
    this.voo = { t: 0, duracao: Math.max(1.8, this.curva.getLength() / 2.2), pouso: pouso,
                 menor: Infinity, somDeNovo: false };
    this.estado = 'voando';
    this.el.__foraDaRegra = true;
    this.trocarClipe('voo');
    this.avisarSom('voo');
    this.el.emit('animal-passagem', { fase: 'inicio', tipo: 'voo' }, false);
    return true;
  },

  voar: function (dt) {
    const v = this.voo;
    v.t += dt;
    const u = Math.min(v.t / v.duracao, 1);
    const ponto = this.curva.getPointAt(u, this.posicao);
    this.el.object3D.position.copy(ponto);

    /* o corpo segue o caminho, de barriga para baixo */
    const frente = this.curva.getTangentAt(Math.min(u, 0.995), this.frente).normalize();
    this.lado.set(0, 1, 0).cross(frente).normalize();
    const cima = this.aux.crossVectors(frente, this.lado).normalize();
    this.matriz.makeBasis(this.lado, cima, frente);
    this.qAlvo.setFromRotationMatrix(this.matriz);
    this.el.object3D.quaternion.slerp(this.qAlvo, 1 - Math.exp(-dt * 14));

    const camera = this.el.sceneEl.camera;
    if (camera) {
      camera.getWorldPosition(this.olho);
      v.menor = Math.min(v.menor, ponto.distanceTo(this.olho));
    }
    /* o zumbido dura 1,3 s; num voo mais longo, ele volta */
    if (!v.somDeNovo && v.t > 1.2 && v.duracao - v.t > 0.5) {
      v.somDeNovo = true;
      this.avisarSom('voo');
    }

    if (u < 1) {
      return;
    }
    /* pousou: volta a andar no chão */
    this.sup = this.sups.chao;
    this.U = v.pouso.u;
    this.V = v.pouso.v;
    this.prenderNaSuperficie();
    this.h = Math.atan2(frente.dot(this.sup.v), frente.dot(this.sup.u));
    this.aplicarPose(1, true);
    this.el.__foraDaRegra = false;
    this.parar(0.6, 1.8);
    this.el.emit('animal-passagem', { fase: 'fim', tipo: 'voo', menor: +v.menor.toFixed(2) }, false);
    this.voo = null;
  },

  /* ---------- a aranha desce pelo fio ----------

     Ela precisa estar no teto. Primeiro anda até o ponto de
     partida, ao lado e um pouco à frente da pessoa; ali começa a
     travessia (comecarPendulo). */
  irParaOFio: function () {
    const teto = this.sups.teto;
    if (!teto || this.sup !== teto) {
      return false;
    }
    const e = this.eixosDaCamera();
    if (!e) {
      return false;
    }
    const giro = this.sorteia(-0.5, 0.5);
    const sentido = this.sorteia(0, 1) < 0.5 ? 1 : -1;
    const dir = e.Rh.clone().multiplyScalar(Math.cos(giro) * sentido)
      .addScaledVector(e.Fh, Math.sin(giro) * sentido);
    const centro = e.C.clone().addScaledVector(e.Fh, 0.42);
    const pontoNoTeto = function (p) {
      const rel = p.clone().sub(teto.o);
      return { u: rel.dot(teto.u), v: rel.dot(teto.v) };
    };
    const a0 = pontoNoTeto(centro.clone().addScaledVector(dir, -0.8));
    const a1 = pontoNoTeto(centro.clone().addScaledVector(dir, 0.8));
    const dentro = function (a) {
      return a.u >= teto.u0 && a.u <= teto.u1 && a.v >= teto.v0 && a.v <= teto.v1;
    };
    if (!dentro(a0) || !dentro(a1)) {
      return false;
    }
    this.vaiPassar = { a0: a0, a1: a1 };
    this.alvo = { u: a0.u, v: a0.v };
    this.estado = 'andando';
    this.correndo = false;
    this.trocarClipe('movendo');
    this.el.emit('animal-passagem', { fase: 'a-caminho', tipo: 'fio' }, false);
    return true;
  },

  comecarPendulo: function () {
    const teto = this.sup;
    const passar = this.vaiPassar;
    const A0 = pontoDaSuperficie(teto, passar.a0.u, passar.a0.v, new AFRAME.THREE.Vector3());
    const A1 = pontoDaSuperficie(teto, passar.a1.u, passar.a1.v, new AFRAME.THREE.Vector3());
    const camera = this.el.sceneEl.camera;
    const olhoY = camera ? camera.getWorldPosition(this.olho).y : 1.6;
    this.pend = { A0: A0, A1: A1, t: 0, duracao: 3.2,
                  comprimento: Math.max(0.5, A0.y - (olhoY - 0.03)), menor: Infinity };
    this.ancora = A0.clone();
    this.descida = 0;
    this.garantirFio();
    this.estado = 'pendulo';
    this.el.__foraDaRegra = true;
    this.trocarClipe('parado');
    this.el.emit('animal-passagem', { fase: 'inicio', tipo: 'fio' }, false);
  },

  /* O ponto onde o fio está preso corre pelo teto de um lado para
     o outro, enquanto o fio desce e sobe: o corpo passa na altura
     dos olhos quando está à frente do rosto, e chega ao teto do
     outro lado. */
  atravessarNoFio: function (dt) {
    const pd = this.pend;
    pd.t += dt;
    const x = Math.min(pd.t / pd.duracao, 1);
    const suave = x * x * (3 - 2 * x);
    this.ancora.lerpVectors(pd.A0, pd.A1, suave);
    this.descida = pd.comprimento * Math.pow(Math.sin(Math.PI * x), 0.7);
    this.posarNoFio(dt);

    const camera = this.el.sceneEl.camera;
    if (camera) {
      camera.getWorldPosition(this.olho);
      pd.menor = Math.min(pd.menor, this.el.object3D.position.distanceTo(this.olho));
    }

    if (x < 1) {
      return;
    }
    this.U = this.vaiPassar.a1.u;
    this.V = this.vaiPassar.a1.v;
    this.prenderNaSuperficie();
    this.vaiPassar = null;
    this.descida = 0;
    this.fio.object3D.visible = false;
    this.aplicarPose(1, true);
    this.el.__foraDaRegra = false;
    this.parar(1.0, 2.5);
    this.el.emit('animal-passagem', { fase: 'fim', tipo: 'fio', menor: +pd.menor.toFixed(2) }, false);
    this.pend = null;
  },

  /* ---------------------------------------------------------
     POSE: posição e orientação a partir da superfície
     --------------------------------------------------------- */
  aplicarPose: function (dt, imediato) {
    const s = this.sup;
    const p = pontoDaSuperficie(s, this.U, this.V, this.posicao);
    p.addScaledVector(s.n, 0.002 + (this.elevacao || 0));
    this.el.object3D.position.copy(p);

    const frente = this.frente.set(0, 0, 0)
      .addScaledVector(s.u, Math.cos(this.h))
      .addScaledVector(s.v, Math.sin(this.h));
    this.lado.crossVectors(s.n, frente);
    this.matriz.makeBasis(this.lado, s.n, frente);
    this.qAlvo.setFromRotationMatrix(this.matriz);

    if (imediato) {
      this.el.object3D.quaternion.copy(this.qAlvo);
    } else {
      this.el.object3D.quaternion.slerp(this.qAlvo, 1 - Math.exp(-dt * 12));
    }
  },

  remove: function () {
    if (this.fio && this.fio.parentNode) {
      this.fio.parentNode.removeChild(this.fio);
    }
  }
});

/* =========================================================
   O COMPONENTE "agenda" — quando cada animal aparece

   Guarda uma lista de "aos N segundos, faça isto" e a cumpre
   contando o tempo de CENA, quadro a quadro. Com a aba em
   segundo plano ou o celular apagado, a cena para e a agenda
   também: nenhum animal aparece sem que a pessoa esteja ali
   para vê-lo — o que estragaria a medida de quanto tempo ela
   leva para olhar para ele.

   Usado por experiencia.js, que liga a agenda junto com as
   métricas.
   ========================================================= */
AFRAME.registerComponent('agenda', {

  init: function () {
    this.itens = [];
    this.tempo = 0;
    this.ativa = false;
  },

  agendar: function (segundos, acao) {
    this.itens.push({ quando: segundos, acao: acao });
    this.itens.sort(function (a, b) { return a.quando - b.quando; });
  },

  ligar: function () {
    this.ativa = true;
  },

  /* esvazia a agenda e zera o relógio: usada na troca de nível,
     que acontece na mesma página */
  limpar: function () {
    this.itens = [];
    this.tempo = 0;
    this.ativa = false;
  },

  tick: function (tempo, intervalo) {
    /* um quadro de mais de 1 s é a volta de uma pausa: não conta */
    if (!this.ativa || intervalo > 1000) {
      return;
    }
    this.tempo = this.tempo + intervalo / 1000;
    while (this.itens.length && this.itens[0].quando <= this.tempo) {
      this.itens.shift().acao();
    }
  }
});
