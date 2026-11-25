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

   Tudo devagar o bastante para não assustar: o objetivo é um
   animal vivo, não um animal que ataca.
   --------------------------------------------------------- */
const PERFIS_DE_VIDA = {
  barata: { anda: 0.5, vira: 320, pausa: [0.2, 1.4], trecho: [0.4, 1.8], zigue: 1.4,
            paredes: true, outraSuperficie: 0.5 },
  aranha: { anda: 0.3, vira: 140, pausa: [0.8, 3.5], trecho: [0.4, 2.0], zigue: 0.4,
            paredes: true, outraSuperficie: 0.45, fio: 0.5 },
  rato:   { anda: 0.5, vira: 220, pausa: [0.6, 3.5], trecho: [0.8, 3.0], zigue: 0.5,
            esconder: 0.2, correr: 0.35, chamado: 0.18 },
  sapo:   { pulo: true, distanciaPulo: [0.35, 0.9], alturaPulo: 0.22, pausa: [1.0, 5.0],
            chamado: 0.3 },
  cobra:  { anda: 0.16, vira: 40, pausa: [2.0, 6.0], trecho: [0.8, 2.5], zigue: 0.2,
            serpenteia: true, alerta: 0.8 }
};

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

  escolherAlvo: function () {
    const p = this.perfil;
    const s = this.sup;
    this.meta = null;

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
    }

    if (this.estado !== 'descendo' && this.estado !== 'pendurada' && this.estado !== 'subindo') {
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
    this.h += zigue * (p.zigue || 0) * dt;

    let velocidade = p.anda * (this.correndo ? 2.0 : 1) * (0.6 + 0.4 * this.ritmo);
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
      if (this.raio) {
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
    this.tempo = this.sorteia(p.pausa[0], p.pausa[1]) / this.ritmo;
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

    /* o corpo pende de cabeça para baixo, com as costas para
       quem observa, e balança de leve */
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
        * (this.destino ? 1.25 : 1);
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
        this.tempo = this.sorteia(p.pausa[0], p.pausa[1]) / this.ritmo;
        if (p.chamado && this.sorteia(0, 1) < p.chamado) {
          this.avisarSom('chamado');
        }
      }
    }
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
