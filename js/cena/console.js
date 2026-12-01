/* =========================================================
   COMPONENTE "console-cena"
   ---------------------------------------------------------
   O painel de informação da experiência, desenhado DENTRO do
   mundo 3D.

   POR QUE ISSO EXISTE

   Até aqui, toda a interface era HTML sobreposto ao canvas:
   uma camada plana por cima da cena. Isso trazia dois
   problemas, os dois apontados na orientação:

   1. Dentro do óculos de Realidade Virtual essa camada
      simplesmente não existe. O WebXR mostra só a cena 3D,
      então quem entrava no óculos ficava sem nível, sem
      instrução e sem botão nenhum.

   2. Mesmo no computador, os painéis tapavam o cenário. A
      informação ficava "por cima" do trabalho, em vez de
      fazer parte dele.

   A solução é a mesma dos dois casos: a interface vira um
   OBJETO da cena. Ela tem posição, tem profundidade, é
   iluminada pela mesma câmera e aparece no óculos.

   COMO O DESENHO É FEITO

   Desenhamos o painel inteiro num <canvas>, como se fosse um
   programa de pintura, e usamos essa imagem como textura de
   um plano. Um canvas só, com tudo dentro.

   Poderia ser um plano para cada pedaço de texto, mas aí
   seriam oito ou nove objetos para a placa de vídeo desenhar
   a cada quadro, em vez de um. Num protótipo que já carrega
   24 baratas animadas, isso importa.

   Este componente é parente do "painel-texto" (painel.js),
   que ficou responsável só pelos botões: ali cada botão
   precisa ser um objeto separado, porque cada um recebe o
   próprio clique.
   ========================================================= */

AFRAME.registerComponent('console-cena', {

  schema: {
    /* identificação, na faixa de cima */
    animal: { type: 'string', default: '' },
    fobia: { type: 'string', default: '' },

    /* progressão */
    nivel: { type: 'number', default: 1 },
    total: { type: 'number', default: 5 },
    nivelNome: { type: 'string', default: '' },
    instrucao: { type: 'string', default: '' },

    /* rodapé, atualizado durante a sessão */
    tempo: { type: 'string', default: '00:00' },
    desconforto: { type: 'string', default: '' },
    proximo: { type: 'string', default: '' },

    /* versão do sistema, pequena no canto: mostra se o navegador
       está rodando a versão nova ou uma cópia guardada */
    versao: { type: 'string', default: '' },

    /* tamanho do plano, em metros */
    largura: { type: 'number', default: 0.74 },
    altura: { type: 'number', default: 0.46 }
  },

  /* Pixels de imagem por metro de painel. Mais pixels deixam
     o texto mais nítido e gastam mais memória de vídeo.
     760 foi o valor que ficou legível a 75 cm de distância
     sem serrilhar as letras. */
  PIXELS_POR_METRO: 760,

  /* As mesmas cores do HUD em HTML (experiencia.css), para o
     console não parecer de outro sistema. */
  COR: {
    fundo: 'rgba(14, 18, 25, 0.93)',
    borda: 'rgba(255, 255, 255, 0.16)',
    texto: '#ECF1F8',
    suave: '#9FADC0',
    ciano: '#3ED0C0',
    verde: '#4ADE80'
  },

  FONTE: '"Segoe UI", Roboto, Arial, sans-serif',

  init: function () {
    this.canvas = document.createElement('canvas');
    this.contexto = this.canvas.getContext('2d');

    /* a textura é criada em criarMalha, com o tamanho certo */
    this.textura = null;

    /* MeshBasicMaterial ignora a iluminação da cena. É o certo
       para interface: o texto precisa continuar legível numa
       floresta escura ou numa cozinha clara. */
    this.material = new AFRAME.THREE.MeshBasicMaterial({
      transparent: true
    });

    this.criarMalha();
  },

  criarMalha: function () {
    const d = this.data;

    const largura = Math.round(d.largura * this.PIXELS_POR_METRO);
    const altura = Math.round(d.altura * this.PIXELS_POR_METRO);

    /* MUDOU O TAMANHO: textura nova.
       A placa de vídeo reserva o espaço da textura no primeiro
       envio, com o tamanho que o canvas tinha. Se o canvas muda
       de tamanho depois (troca de arranjo ao entrar no VR, ao
       girar o celular), os envios seguintes não cabem nesse
       espaço e são recusados (GL_INVALID_VALUE): a imagem fica
       congelada no último desenho aceito, mesmo com os dados
       certos. Era isso que prendia o painel em "Nível 1 de 5" e
       "00:00". Uma textura nova reserva o espaço do tamanho novo. */
    if (!this.textura || this.canvas.width !== largura || this.canvas.height !== altura) {
      this.canvas.width = largura;
      this.canvas.height = altura;
      if (this.textura) {
        this.textura.dispose();
      }
      this.textura = new AFRAME.THREE.CanvasTexture(this.canvas);
      this.textura.colorSpace = AFRAME.THREE.SRGBColorSpace;
      this.material.map = this.textura;
      this.material.needsUpdate = true;
    }

    const geometria = new AFRAME.THREE.PlaneGeometry(d.largura, d.altura);

    if (this.malha) {
      this.malha.geometry.dispose();
      this.malha.geometry = geometria;
    } else {
      this.malha = new AFRAME.THREE.Mesh(geometria, this.material);
      this.el.setObject3D('mesh', this.malha);
    }

    this.desenhar();
  },

  /* Roda sempre que qualquer propriedade muda — inclusive o
     tempo, que muda a cada segundo. */
  update: function (anterior) {
    const mudouTamanho = anterior &&
      (anterior.largura !== this.data.largura ||
       anterior.altura !== this.data.altura);

    if (mudouTamanho || !this.malha) {
      this.criarMalha();
    } else {
      this.desenhar();
    }
  },

  /* ---------------------------------------------------------
     Quebra um texto em linhas que cabem numa largura.
     O canvas não faz isso sozinho: é preciso medir palavra
     por palavra e decidir onde cortar.
     --------------------------------------------------------- */
  quebrarEmLinhas: function (texto, larguraMaxima) {
    const palavras = texto.split(' ');
    const linhas = [];
    let linha = '';

    palavras.forEach((palavra) => {
      const tentativa = linha ? linha + ' ' + palavra : palavra;

      if (this.contexto.measureText(tentativa).width > larguraMaxima && linha) {
        linhas.push(linha);
        linha = palavra;
      } else {
        linha = tentativa;
      }
    });

    if (linha) {
      linhas.push(linha);
    }

    return linhas;
  },

  /* Retângulo de cantos arredondados. roundRect é recente;
     em navegador antigo desenhamos um retângulo comum em vez
     de deixar a página quebrar. */
  caixa: function (x, y, largura, altura, raio) {
    const ctx = this.contexto;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, largura, altura, raio);
    } else {
      ctx.rect(x, y, largura, altura);
    }
  },

  /* ---------------------------------------------------------
     O DESENHO

     Tudo em proporção da largura do canvas (L), nunca em
     pixels fixos. Assim o painel pode mudar de tamanho em
     metros sem que o texto saia do lugar.
     --------------------------------------------------------- */
  desenhar: function () {
    const ctx = this.contexto;
    const d = this.data;
    const L = this.canvas.width;
    const A = this.canvas.height;
    const margem = L * 0.055;

    ctx.clearRect(0, 0, L, A);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    /* ---------- fundo ---------- */
    ctx.fillStyle = this.COR.fundo;
    this.caixa(0, 0, L, A, L * 0.028);
    ctx.fill();
    ctx.strokeStyle = this.COR.borda;
    ctx.lineWidth = L * 0.005;
    ctx.stroke();

    let y = margem;

    /* ---------- faixa de cima: qual animal, qual fobia ---------- */
    if (d.animal) {
      const corpo = L * 0.048;
      ctx.font = '600 ' + corpo + 'px ' + this.FONTE;
      ctx.fillStyle = this.COR.suave;

      const etiqueta = d.fobia
        ? d.animal.toUpperCase() + '  ·  ' + d.fobia
        : d.animal.toUpperCase();

      ctx.fillText(etiqueta, margem, y);
      if (d.versao) {
        ctx.font = '400 ' + (L * 0.032) + 'px ' + this.FONTE;
        ctx.textAlign = 'right';
        ctx.fillText('v. ' + d.versao, L - margem, y + L * 0.008);
        ctx.textAlign = 'left';
      }
      y += corpo * 1.9;
    }

    /* ---------- nível ---------- */
    const tamNivel = L * 0.092;
    ctx.font = '700 ' + tamNivel + 'px ' + this.FONTE;
    ctx.fillStyle = this.COR.ciano;
    ctx.fillText(`NÍVEL ${d.nivel} DE ${d.total}`, margem, y);
    y += tamNivel * 1.25;

    if (d.nivelNome) {
      const tamNome = L * 0.066;
      ctx.font = '400 ' + tamNome + 'px ' + this.FONTE;
      ctx.fillStyle = this.COR.texto;
      ctx.fillText(d.nivelNome, margem, y);
      y += tamNome * 1.6;
    }

    /* ---------- trilha: uma barra por nível ----------
       Barras, e não bolinhas: numa textura vista de lado, um
       retângulo continua legível e um círculo pequeno vira
       um borrão. */
    const vaoTrilha = L - margem * 2;
    const larguraBarra = (vaoTrilha - (d.total - 1) * L * 0.012) / d.total;
    const alturaBarra = L * 0.013;

    for (let i = 1; i <= d.total; i++) {
      const x = margem + (i - 1) * (larguraBarra + L * 0.012);
      ctx.fillStyle = i <= d.nivel ? this.COR.verde : 'rgba(255, 255, 255, 0.14)';
      this.caixa(x, y, larguraBarra, alturaBarra, alturaBarra / 2);
      ctx.fill();
    }

    y += alturaBarra + L * 0.045;

    /* ---------- instrução do nível ---------- */
    if (d.instrucao) {
      /* Letra maior (pedido na revisão da experiência): 5% da largura. Se a
         instrução não couber até o rodapé, a letra diminui aos
         poucos, até dois terços disso, em vez de invadir o rodapé. */
      let tamTexto = L * 0.060;
      ctx.font = '400 ' + tamTexto + 'px ' + this.FONTE;
      ctx.fillStyle = this.COR.texto;

      let linhas = this.quebrarEmLinhas(d.instrucao, L - margem * 2);
      let alturaLinha = tamTexto * 1.35;
      const ateORodape = A - margem - L * 0.058 - L * 0.040 * 1.15 - L * 0.035 - y;
      while (linhas.length * alturaLinha > ateORodape && tamTexto > L * 0.040) {
        tamTexto = tamTexto * 0.95;
        ctx.font = '400 ' + tamTexto + 'px ' + this.FONTE;
        linhas = this.quebrarEmLinhas(d.instrucao, L - margem * 2);
        alturaLinha = tamTexto * 1.35;
      }

      linhas.forEach((linha) => {
        ctx.fillText(linha, margem, y);
        y += alturaLinha;
      });
    }

    /* ---------- rodapé ----------
       Fica ancorado embaixo, e não depois do texto: assim ele
       não dança quando a instrução tem uma linha a mais.

       São até três medidas (tempo, desconforto e próximo nível), distribuídas no vão. As que não se
       aplicam ao nível simplesmente não aparecem — campo vazio
       em painel pequeno só ocupa espaço. */
    const tamRodape = L * 0.058;
    const tamRotulo = L * 0.040;
    const yRodape = A - margem - tamRodape;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = L * 0.003;
    ctx.beginPath();
    const yLinha = yRodape - tamRotulo * 1.15 - L * 0.02;
    ctx.moveTo(margem, yLinha);
    ctx.lineTo(L - margem, yLinha);
    ctx.stroke();

    const medidas = [{ rotulo: 'TEMPO', valor: d.tempo, cor: this.COR.texto }];

    if (d.desconforto) {
      medidas.push({
        rotulo: 'DESCONFORTO', valor: d.desconforto, cor: this.COR.ciano
      });
    }

    if (d.proximo) {
      medidas.push({
        rotulo: 'PRÓXIMO', valor: d.proximo, cor: this.COR.verde
      });
    }

    const vao = L - margem * 2;

    medidas.forEach((medida, i) => {
      /* a primeira alinha à esquerda, a última à direita, e a do
         meio fica no centro: assim o rodapé ocupa a largura toda
         com uma, duas ou três medidas, sem reposicionar nada */
      let x;
      if (i === 0) {
        ctx.textAlign = 'left';
        x = margem;
      } else if (i === medidas.length - 1) {
        ctx.textAlign = 'right';
        x = L - margem;
      } else {
        ctx.textAlign = 'center';
        x = margem + vao / 2;
      }

      ctx.font = '400 ' + tamRotulo + 'px ' + this.FONTE;
      ctx.fillStyle = this.COR.suave;
      ctx.fillText(medida.rotulo, x, yRodape - tamRotulo * 1.15);

      ctx.font = '700 ' + tamRodape + 'px ' + this.FONTE;
      ctx.fillStyle = medida.cor;
      ctx.fillText(medida.valor, x, yRodape);
    });

    ctx.textAlign = 'left';

    /* avisa o Three.js que a imagem mudou e precisa ser
       reenviada para a placa de vídeo */
    this.textura.needsUpdate = true;
  },

  remove: function () {
    this.el.removeObject3D('mesh');
    this.textura.dispose();
    this.material.dispose();
  }

});

/* =========================================================
   COMPONENTE "aviso-flutuante"
   ---------------------------------------------------------
   O painel com o nível e a instrução.

   A primeira versão aparecia no centro da visão e sumia sozinha
   depois de alguns segundos; a segunda ficava parada no alto.
   Nas duas, ou a mensagem tapava a cena, ou não dava para lê-la
   de novo. Agora (pedido na revisão da experiência):

   ESTACIONADA  no alto do campo de visão, pequena e um pouco
                transparente, longe dos animais, que estão no
                chão, nos móveis e nas paredes baixas;
   LENDO        quando a mira (ou o cursor, ou o raio do
                controle) aponta para ela, desce suavemente, chega
                mais perto e cresce, para ser lida; quando deixa de
                ser apontada, volta para o alto.

   Tudo se move por suavização exponencial, quadro a quadro: nada
   aparece nem some de uma vez.

   CUIDADOS

   - Ao descer, a mensagem sai de baixo da mira, e a mira
     "sairia" dela, que subiria, e desceria de novo... Para não
     haver esse vaivém, a área que reconhece o apontar é maior que
     o painel e se estende para cima, e a volta só começa depois
     de meio segundo sem ninguém apontando.
   - A mensagem acompanha a pessoa sem grudar no olhar: só muda de
     direção quando ela se vira mais de 35 graus, e não enquanto
     está sendo lida.
   - Uma mensagem nova (outro nível) dá um pulso no alto, para ser
     notada, mas não desce sozinha. Os avisos curtos que respondem
     a uma ação da pessoa ("chegue mais perto para tocar") descem
     por alguns segundos, porque ela acabou de interagir.
   - Na preparação do VR Box o painel é o quadro de "pronto?", e
     quem o posiciona é experiencia.js (fixar).

   Usa: painel-texto (no mesmo elemento) e a câmera da cena.
   ========================================================= */
AFRAME.registerComponent('aviso-flutuante', {

  schema: {
    alto: { type: 'number', default: 4 },        // graus acima do horizonte, estacionada
    descida: { type: 'number', default: 7 },     // quantos graus desce para leitura
    distanciaAlto: { type: 'number', default: 1.45 },
    distanciaLer: { type: 'number', default: 1.1 },
    escala: { type: 'number', default: 1 }       // o VR Box aumenta tudo
  },

  init: function () {
    const T = AFRAME.THREE;
    this.posCamera = new T.Vector3();
    this.frente = new T.Vector3();
    this.alvoOlhar = new T.Vector3();

    this.fixo = false;
    this.apontando = new Set();
    this.semApontarDesde = -Infinity;
    this.forcarAte = 0;
    this.pulso = 0;

    /* estado atual (suavizado) */
    this.giro = null;
    this.giroAlvo = 0;
    this.elev = this.data.alto;
    this.dist = this.data.distanciaAlto;
    this.tam = 0.72;
    this.opac = 0.8;

    const d = this.el.getAttribute('painel-texto') || {};
    this.principal = { titulo: d.titulo || '', texto: d.texto || '' };
    this.lidas = new Set();

    /* a área que reconhece o apontar: invisível, maior que o painel
       e esticada para cima (ver CUIDADOS) */
    const area = document.createElement('a-plane');
    area.classList.add('aviso-alvo', 'alvo');
    area.setAttribute('material', { visible: false });
    this.el.appendChild(area);
    this.area = area;
    this.medidaDaArea = '';

    this.aoEntrar = (evento) => {
      this.apontando.add((evento.detail && evento.detail.cursorEl) || 'algum');
      const chave = this.principal.titulo + '|' + this.principal.texto;
      if (!this.fixo && !this.lidas.has(chave)) {
        this.lidas.add(chave);
        this.el.emit('aviso-lido', { titulo: this.principal.titulo }, false);
      }
    };
    this.aoSair = (evento) => {
      this.apontando.delete((evento.detail && evento.detail.cursorEl) || 'algum');
      if (!this.apontando.size) {
        this.semApontarDesde = performance.now();
      }
    };
    this.el.addEventListener('mouseenter', this.aoEntrar);
    this.el.addEventListener('mouseleave', this.aoSair);
    this.el.classList.add('aviso-alvo');
  },

  remove: function () {
    this.el.removeEventListener('mouseenter', this.aoEntrar);
    this.el.removeEventListener('mouseleave', this.aoSair);
    if (this.area.parentNode) {
      this.area.parentNode.removeChild(this.area);
    }
  },

  /* a mensagem do nível: fica no alto, com um pulso para ser
     notada */
  mostrarPrincipal: function (titulo, texto) {
    this.principal = { titulo: titulo, texto: texto };
    this.temporaria = null;
    this.el.setAttribute('painel-texto', { titulo: titulo, texto: texto, destacado: true });
    this.pulso = 1;
  },

  /* um aviso curto, em resposta a uma ação da pessoa: desce por
     "ms" milissegundos e depois volta a mensagem do nível */
  mostrarTemporaria: function (texto, ms) {
    this.el.setAttribute('painel-texto', { titulo: '', texto: texto, destacado: true });
    this.forcarAte = performance.now() + ms;
    clearTimeout(this.relogio);
    this.relogio = setTimeout(() => {
      this.el.setAttribute('painel-texto', {
        titulo: this.principal.titulo, texto: this.principal.texto, destacado: true
      });
    }, ms);
  },

  /* na preparação do VR Box, quem posiciona é experiencia.js */
  fixar: function (sim) {
    this.fixo = Boolean(sim);
    if (sim) {
      this.el.object3D.scale.setScalar(this.data.escala);
      const malha = this.el.getObject3D('mesh');
      if (malha && malha.material) {
        malha.material.opacity = 1;
      }
    } else {
      this.giro = null;   // recomeça à frente de onde a pessoa olha
    }
  },

  mostrarArea: function (sim) {
    if (sim === this.areaVisivel) {
      return;
    }
    this.areaVisivel = sim;
    this.el.classList.toggle('aviso-alvo', sim);
    this.area.classList.toggle('aviso-alvo', sim);
    this.area.classList.toggle('alvo', sim);
    if (!sim) {
      this.apontando.clear();
    }
    this.el.sceneEl.querySelectorAll('[raycaster]').forEach(function (r) {
      if (r.components.raycaster) {
        r.components.raycaster.refreshObjects();
      }
    });
  },

  lendo: function () {
    const agora = performance.now();
    return this.apontando.size > 0 || agora - this.semApontarDesde < 500 || agora < this.forcarAte;
  },

  ajustarArea: function () {
    const d = this.el.getAttribute('painel-texto') || {};
    const medida = d.largura + 'x' + d.altura;
    if (medida === this.medidaDaArea) {
      return;
    }
    this.medidaDaArea = medida;
    this.area.setAttribute('width', d.largura * 1.15);
    this.area.setAttribute('height', d.altura * 1.9);
    this.area.setAttribute('position', '0 ' + (d.altura * 0.35) + ' -0.002');
    /* os apontadores precisam saber que a área existe */
    this.el.sceneEl.querySelectorAll('[raycaster]').forEach(function (r) {
      if (r.components.raycaster) {
        r.components.raycaster.refreshObjects();
      }
    });
  },

  tick: function (tempo, intervalo) {
    this.ajustarArea();
    /* a câmera ativa da cena, buscada na hora: na inicialização
       ela pode ainda não existir */
    const camera3D = this.el.sceneEl.camera;
    this.camera = camera3D && camera3D.el;
    if (this.fixo) {
      this.el.object3D.visible = true;
      this.mostrarArea(true);
      return;
    }
    if (!this.camera) {
      return;
    }
    const dt = Math.min(intervalo || 16, 100) / 1000;
    const k = 1 - Math.exp(-dt * 5);
    const cam = this.camera.object3D;

    /* Sem mensagem para mostrar, o painel some (aos poucos) e a
       área deixa de reconhecer o apontar. A mensagem do nível
       mora no console (console-flutuante); este painel fica para
       os avisos curtos e para a preparação do VR Box. */
    const temMensagem = Boolean(this.principal.texto) || performance.now() < this.forcarAte;
    if (temMensagem) {
      this.el.object3D.visible = true;
      this.mostrarArea(true);
    } else if (this.opac < 0.03) {
      this.el.object3D.visible = false;
      this.mostrarArea(false);
      return;
    }

    /* para onde a pessoa está virada (só o giro horizontal) */
    this.frente.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const giroAgora = Math.atan2(-this.frente.x, -this.frente.z);
    if (this.giro === null) {
      this.giro = this.giroAlvo = giroAgora;
    }
    const lendo = this.lendo();
    const diferenca = Math.atan2(Math.sin(giroAgora - this.giroAlvo), Math.cos(giroAgora - this.giroAlvo));
    if (!lendo && Math.abs(diferenca) > 35 * Math.PI / 180) {
      this.giroAlvo = giroAgora;
    }
    const falta = Math.atan2(Math.sin(this.giroAlvo - this.giro), Math.cos(this.giroAlvo - this.giro));
    this.giro += falta * k;

    /* alvo de cada grandeza, conforme o estado */
    const elevAlvo = lendo ? this.data.alto - this.data.descida : this.data.alto;
    const distAlvo = lendo ? this.data.distanciaLer : this.data.distanciaAlto;
    const tamAlvo = lendo ? 1 : 0.72;
    const opacAlvo = !temMensagem ? 0 : (lendo ? 1 : 0.8);
    this.elev += (elevAlvo - this.elev) * k;
    this.dist += (distAlvo - this.dist) * k;
    this.tam += (tamAlvo - this.tam) * k;
    this.opac += (opacAlvo - this.opac) * k;
    this.pulso = Math.max(0, this.pulso - dt * 1.2);

    /* posição: à frente (no giro suavizado), na elevação e na
       distância atuais, a partir de onde está a cabeça */
    const e = this.elev * Math.PI / 180;
    const p = this.el.object3D.position;
    p.set(cam.position.x - Math.sin(this.giro) * Math.cos(e) * this.dist,
          cam.position.y + Math.sin(e) * this.dist,
          cam.position.z - Math.cos(this.giro) * Math.cos(e) * this.dist);

    /* virada para os olhos */
    cam.getWorldPosition(this.alvoOlhar);
    this.el.object3D.lookAt(this.alvoOlhar);

    const bump = 1 + 0.12 * Math.sin(this.pulso * Math.PI) * (lendo ? 0 : 1);
    this.el.object3D.scale.setScalar(this.tam * this.data.escala * bump);

    const malha = this.el.getObject3D('mesh');
    if (malha && malha.material) {
      malha.material.opacity = this.opac;
    }
  }
});

/* =========================================================
   COMPONENTE "console-flutuante"
   ---------------------------------------------------------
   O console (nível, fobia, instrução, tempo e os seis botões)
   não fica mais na frente dos olhos (pedido na revisão da
   experiência):

   NO ALTO     estacionado acima da área principal do campo de
               visão, menor, só a borda de baixo aparecendo no
               alto da tela; não cobre os animais nem o ambiente;
   ABERTO      quando a pessoa olha para cima (ou aponta para ele
               com a mira, o cursor ou o raio do controle), ele
               desce suavemente para a frente dela, maior e mais
               perto, para ler e apertar os botões;
   DE VOLTA    quando ela volta a olhar para a frente e não está
               apontando para ele, sobe de novo, liberando a visão.

   "Olhar para cima" é medido pela inclinação da cabeça em
   relação à posição de repouso: 0 grau nos óculos, e os 28 graus
   para baixo com que a câmera começa na tela. Abre acima de 20
   graus a mais que o repouso e fecha abaixo de 6: a diferença
   entre os dois (histerese) evita que ele fique abrindo e
   fechando no limite. Apontar para ele também o mantém aberto,
   de modo que dá para baixar o olhar até os botões de baixo sem
   que ele suba; meio segundo sem apontar é a folga para trocar
   de um botão para outro.

   Ao abrir, ele vem para a direção em que a pessoa está virada;
   estacionado, só muda de direção quando ela se vira mais de 35
   graus. Tudo se move por suavização exponencial.

   experiencia.js informa o tamanho do conjunto (topo e base, em
   relação à origem, e largura), que muda com o arranjo de cada
   aparelho, e a escala (o VR Box aumenta tudo).
   ========================================================= */
AFRAME.registerComponent('console-flutuante', {

  schema: {
    topo: { type: 'number', default: 0.32 },
    base: { type: 'number', default: -0.46 },
    largura: { type: 'number', default: 0.74 },
    escala: { type: 'number', default: 1 },
    repouso: { type: 'number', default: 0 },        // inclinação de repouso (graus)
    abrirAcima: { type: 'number', default: 20 },    // abre acima de repouso + isto
    fecharAbaixo: { type: 'number', default: 6 },   // fecha abaixo de repouso + isto
    bordaAlta: { type: 'number', default: 31 },     // estacionado: a borda de baixo fica aqui
    centroAberto: { type: 'number', default: 12 },  // aberto: o centro fica aqui
    distanciaAlto: { type: 'number', default: 1.5 },
    distanciaAberto: { type: 'number', default: 1.2 }
  },

  init: function () {
    const T = AFRAME.THREE;
    this.frente = new T.Vector3();
    this.olho = new T.Vector3();
    this.apontando = new Set();
    this.semApontarDesde = -Infinity;
    this.aberto = false;
    this.giro = null;
    this.giroAlvo = 0;
    this.elev = null;
    this.dist = this.data.distanciaAlto;
    this.tam = 0.7;
    this.pulso = 0;
    this.inclinacao = 0;

    const area = document.createElement('a-plane');
    area.setAttribute('material', { visible: false });
    this.el.appendChild(area);
    this.area = area;
    this.areaAtiva = null;

    this.aoEntrar = (evento) => {
      this.apontando.add((evento.detail && evento.detail.cursorEl) || 'algum');
    };
    this.aoSair = (evento) => {
      this.apontando.delete((evento.detail && evento.detail.cursorEl) || 'algum');
      if (!this.apontando.size) {
        this.semApontarDesde = performance.now();
      }
    };
    this.el.addEventListener('mouseenter', this.aoEntrar);
    this.el.addEventListener('mouseleave', this.aoSair);
  },

  update: function () {
    const d = this.data;
    this.area.setAttribute('width', d.largura * 1.08);
    this.area.setAttribute('height', (d.topo - d.base) * 1.08);
    this.area.setAttribute('position', '0 ' + ((d.topo + d.base) / 2) + ' -0.004');
  },

  remove: function () {
    this.el.removeEventListener('mouseenter', this.aoEntrar);
    this.el.removeEventListener('mouseleave', this.aoSair);
    if (this.area.parentNode) {
      this.area.parentNode.removeChild(this.area);
    }
  },

  /* uma informação nova (outro nível): um pulso no alto */
  pulsar: function () {
    this.pulso = 1;
  },

  /* a área só reconhece o apontar enquanto o console aparece:
     escondido (com a escala ou a ajuda abertas), ele não pode
     segurar a mira */
  ativarArea: function (ativa) {
    if (ativa === this.areaAtiva) {
      return;
    }
    this.areaAtiva = ativa;
    this.area.classList.toggle('aviso-alvo', ativa);
    this.area.classList.toggle('alvo', ativa);
    if (!ativa) {
      this.apontando.clear();
    }
    this.el.sceneEl.querySelectorAll('[raycaster]').forEach(function (r) {
      if (r.components.raycaster) {
        r.components.raycaster.refreshObjects();
      }
    });
  },

  /* põe outro painel (a escala, a ajuda) onde o console fica
     quando aberto: à frente de quem olha */
  colocarNaFrente: function (el, distancia) {
    const camera3D = this.el.sceneEl.camera;
    if (!camera3D) {
      return;
    }
    const cam = camera3D.el.object3D;
    this.frente.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const giro = Math.atan2(-this.frente.x, -this.frente.z);
    /* na altura do olhar de quem apertou o botão, entre um pouco
       abaixo do repouso e a altura do console aberto: com o
       console grande, os botões de baixo ficam baixos, e a escala
       aberta no alto ficaria longe do olhar */
    const olhar = Math.asin(Math.max(-1, Math.min(1, this.frente.y))) * 180 / Math.PI;
    const graus = Math.max(this.data.repouso - 8, Math.min(this.data.repouso + this.data.centroAberto - 2, olhar));
    const e = graus * Math.PI / 180;
    const dist = distancia || 1.1;
    el.object3D.position.set(cam.position.x - Math.sin(giro) * Math.cos(e) * dist,
                             cam.position.y + Math.sin(e) * dist,
                             cam.position.z - Math.cos(giro) * Math.cos(e) * dist);
    cam.getWorldPosition(this.olho);
    el.object3D.lookAt(this.olho);
  },

  tick: function (tempo, intervalo) {
    const visivel = this.el.object3D.visible;
    this.ativarArea(visivel);
    const camera3D = this.el.sceneEl.camera;
    if (!camera3D) {
      return;
    }
    const d = this.data;
    const cam = camera3D.el.object3D;
    const dt = Math.min(intervalo || 16, 100) / 1000;
    const k = 1 - Math.exp(-dt * 5);
    const agora = performance.now();

    /* para onde a cabeça aponta: giro e inclinação */
    this.frente.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const giroAgora = Math.atan2(-this.frente.x, -this.frente.z);
    this.inclinacao = Math.asin(Math.max(-1, Math.min(1, this.frente.y))) * 180 / Math.PI;
    const acima = this.inclinacao - d.repouso;
    const apontado = this.apontando.size > 0 || agora - this.semApontarDesde < 500;

    if (!this.aberto && visivel && (acima > d.abrirAcima || this.apontando.size > 0)) {
      this.aberto = true;
      this.giroAlvo = giroAgora;     // desce para a frente de quem olha
      this.el.emit('console-abriu', null, false);
    } else if (this.aberto && (!visivel || (acima < d.fecharAbaixo && !apontado))) {
      this.aberto = false;
      this.el.emit('console-fechou', null, false);
    }

    if (this.giro === null) {
      this.giro = this.giroAlvo = giroAgora;
    }
    const diferenca = Math.atan2(Math.sin(giroAgora - this.giroAlvo), Math.cos(giroAgora - this.giroAlvo));
    if (!this.aberto && Math.abs(diferenca) > 35 * Math.PI / 180) {
      this.giroAlvo = giroAgora;
    }
    this.giro += Math.atan2(Math.sin(this.giroAlvo - this.giro), Math.cos(this.giroAlvo - this.giro)) * k;

    /* tamanho e distância de cada estado; a elevação é a do
       CENTRO do conjunto */
    const altura = d.topo - d.base;
    const distAlvo = this.aberto ? d.distanciaAberto : d.distanciaAlto;
    /* aberto, o painel fica grande (115%), mas nunca mais largo
       que a tela: no celular em pé, o campo de visão horizontal é
       estreito e os botões das pontas sairiam da imagem */
    let tamAberto = 1.15;
    const lente = this.el.sceneEl.camera;
    if (lente && lente.aspect && !this.el.sceneEl.is('vr-mode')) {
      const meiaLargura = Math.atan(Math.tan(lente.fov * Math.PI / 360) * lente.aspect);
      tamAberto = Math.min(tamAberto, 2 * distAlvo * Math.tan(meiaLargura) * 0.94 / (d.largura * d.escala));
    }
    const tamAlvo = this.aberto ? tamAberto : 0.7;
    const meiaAltura = Math.atan2(altura * tamAlvo * d.escala / 2, distAlvo) * 180 / Math.PI;
    const elevAlvo = d.repouso + (this.aberto ? d.centroAberto : d.bordaAlta + meiaAltura);
    if (this.elev === null) {
      this.elev = elevAlvo;
    }
    this.elev += (elevAlvo - this.elev) * k;
    this.dist += (distAlvo - this.dist) * k;
    this.tam += (tamAlvo - this.tam) * k;
    this.pulso = Math.max(0, this.pulso - dt * 0.8);

    const e = this.elev * Math.PI / 180;
    const o = this.el.object3D;
    o.position.set(cam.position.x - Math.sin(this.giro) * Math.cos(e) * this.dist,
                   cam.position.y + Math.sin(e) * this.dist,
                   cam.position.z - Math.cos(this.giro) * Math.cos(e) * this.dist);
    cam.getWorldPosition(this.olho);
    o.lookAt(this.olho);

    const s = this.tam * d.escala * (1 + (this.aberto ? 0 : 0.1 * Math.sin(this.pulso * Math.PI * 3)));
    o.scale.setScalar(s);
    /* a origem do conjunto não é o centro dele: desloca para o
       centro cair na elevação calculada */
    o.translateY(-((d.topo + d.base) / 2) * s);
  }
});

/* =========================================================
   COMPONENTE "anel-tempo"
   ---------------------------------------------------------
   Fica na mira (o círculo no centro da visão). Quando a seleção
   é pelo olhar demorado, um arco em volta do círculo vai se
   fechando enquanto o olhar é mantido: quando ele completa a
   volta, a seleção acontece.

   Pedido na revisão da experiência: sem esse retorno, a pessoa
   não sabe que algo vai acontecer, nem quanto falta. A versão
   anterior só encolhia o círculo, o que não diz quanto falta.

   O tempo total vem do próprio cursor (fuseTimeout), de modo
   que o arco fecha exatamente quando o clique dispara, seja o
   olhar normal (1,2 s), o do VR Box (1,5 s) ou o do quadro de
   preparação (2,5 s).
   ========================================================= */
AFRAME.registerComponent('anel-tempo', {
  schema: {
    cor: { type: 'color', default: '#FFFFFF' }
  },

  init: function () {
    const arco = document.createElement('a-entity');
    arco.setAttribute('geometry', {
      primitive: 'ring', radiusInner: 0.034, radiusOuter: 0.046,
      thetaStart: 90, thetaLength: 0.01, segmentsTheta: 48
    });
    arco.setAttribute('material', {
      color: this.data.cor, shader: 'flat', opacity: 0.95, transparent: true,
      side: 'double'
    });
    arco.setAttribute('visible', false);
    this.el.appendChild(arco);
    this.arco = arco;
    this.desde = null;

    this.aoComecar = () => {
      /* a mensagem não é um botão: apontar para ela não seleciona
         nada, e o arco não deve sugerir o contrário */
      const cursor = this.el.components.cursor;
      const alvo = cursor && cursor.intersectedEl;
      if (alvo && alvo.classList.contains('aviso-alvo')) {
        return;
      }
      this.desde = performance.now();
      this.arco.setAttribute('visible', true);
    };
    this.aoParar = () => { this.desde = null; this.arco.setAttribute('visible', false); };
    this.el.addEventListener('fusing', this.aoComecar);
    this.el.addEventListener('mouseleave', this.aoParar);
    this.el.addEventListener('click', this.aoParar);
  },

  remove: function () {
    this.el.removeEventListener('fusing', this.aoComecar);
    this.el.removeEventListener('mouseleave', this.aoParar);
    this.el.removeEventListener('click', this.aoParar);
    if (this.arco.parentNode) {
      this.arco.parentNode.removeChild(this.arco);
    }
  },

  tick: function () {
    if (this.desde === null) {
      return;
    }
    const cursor = this.el.components.cursor;
    const total = (cursor && cursor.data.fuseTimeout) || 1500;
    const andamento = Math.min((performance.now() - this.desde) / total, 1);
    /* sentido horário, a partir do topo */
    this.arco.setAttribute('geometry', {
      thetaStart: 90 - andamento * 360,
      thetaLength: Math.max(andamento * 360, 0.01)
    });
  }
});

/* =========================================================
   COMPONENTE "cronometro"
   ---------------------------------------------------------
   O tempo do nível, mostrado no console.

   A primeira versão contava com setInterval, um relógio à
   parte do desenho da cena, que começava ao abrir a página e
   não sabia quando o nível começava nem quando a cena parava.
   Este conta no tick, o mesmo laço que desenha a cena (e que
   roda também dentro do modo VR), e só enquanto está ligado:

   - liga quando o nível começa de fato (a medição começa; no VR
     Box, depois de a pessoa dizer que está pronta);
   - zera a cada nível;
   - um quadro de mais de 1 s é a volta de uma pausa (tela
     apagada, aba em segundo plano) e não conta, como nas
     métricas.

   A cada segundo novo, avisa com o evento "cronometro".
   ========================================================= */
AFRAME.registerComponent('cronometro', {
  /* O tempo vem do relógio do aparelho (performance.now), e não da
     soma dos intervalos entre quadros: assim ele é o tempo real
     decorrido mesmo que quadros sejam pulados. A leitura é feita a
     cada quadro (tick) e, de reserva, a cada meio segundo por um
     temporizador, para o painel não ficar parado se o laço de
     desenho for interrompido. */
  init: function () {
    this.acumulado = 0;      // ms contados antes da última pausa
    this.desde = null;       // instante em que voltou a contar
    this.ultimo = -1;
    this.reserva = setInterval(() => this.avisar(), 500);
  },

  remove: function () {
    clearInterval(this.reserva);
  },

  segundosAgora: function () {
    const corrente = this.desde === null ? 0 : performance.now() - this.desde;
    return (this.acumulado + corrente) / 1000;
  },

  zerar: function () {
    this.acumulado = 0;
    this.desde = this.desde === null ? null : performance.now();
    this.ultimo = -1;
    this.avisar();
  },

  ligar: function (sim) {
    if (sim && this.desde === null) {
      this.desde = performance.now();
    } else if (!sim && this.desde !== null) {
      this.acumulado += performance.now() - this.desde;
      this.desde = null;
    }
    this.avisar();
  },

  avisar: function () {
    const s = Math.floor(this.segundosAgora());
    if (s !== this.ultimo) {
      this.ultimo = s;
      this.el.emit('cronometro', { segundos: s }, false);
    }
  },

  tick: function () {
    this.avisar();
  }
});
