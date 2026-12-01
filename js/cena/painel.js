/* =========================================================
   COMPONENTE "painel-texto"
   ---------------------------------------------------------
   Desenha um painel de texto para ser lido DENTRO do óculos
   de Realidade Virtual.

   Por que isso é necessário: a camada de HTML que fica sobre
   a cena (o HUD) desaparece quando o navegador entra em modo
   VR. Lá dentro só existe o mundo 3D — então qualquer texto
   precisa ser um objeto 3D.

   Como funciona: desenhamos o painel num <canvas>, do mesmo
   jeito que se desenha num programa de pintura, e usamos essa
   imagem como textura de um plano.

   A alternativa seria o componente <a-text> do A-Frame, mas
   ele baixa um arquivo de fonte de um servidor externo, e não
   permite controlar o desenho. Com canvas, o painel tem a
   mesma aparência do HUD e não depende de nada.
   ========================================================= */

AFRAME.registerComponent('painel-texto', {

  schema: {
    titulo:     { type: 'string', default: '' },
    texto:      { type: 'string', default: '' },
    largura:    { type: 'number', default: 0.6 },   // em metros
    altura:     { type: 'number', default: 0.3 },   // em metros
    centralizar:{ type: 'boolean', default: false },
    destacado:  { type: 'boolean', default: false }
  },

  /* Quantos pixels de imagem usamos por metro do painel.
     Mais pixels = texto mais nítido e mais memória gasta. */
  PIXELS_POR_METRO: 760,

  init: function () {
    this.canvas = document.createElement('canvas');
    this.contexto = this.canvas.getContext('2d');

    /* a textura é criada em criarMalha, com o tamanho certo */
    this.textura = null;

    /* MeshBasicMaterial ignora a iluminação da cena.
       É o certo para interface: o texto precisa ser legível
       mesmo num ambiente escuro. */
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

  /* Roda sempre que uma propriedade muda. */
  update: function (anterior) {
    const mudouTamanho = anterior &&
      (anterior.largura !== this.data.largura || anterior.altura !== this.data.altura);

    if (mudouTamanho || !this.malha) {
      this.criarMalha();
    } else {
      this.desenhar();
    }
  },

  /* ---------------------------------------------------------
     Quebra um texto longo em linhas que cabem na largura dada.
     O canvas não faz isso sozinho: mede-se palavra por palavra.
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

  /* ---------------------------------------------------------
     Desenha o painel inteiro no canvas.
     --------------------------------------------------------- */
  desenhar: function () {
    const ctx = this.contexto;
    const d = this.data;
    const L = this.canvas.width;
    const A = this.canvas.height;
    const margem = L * 0.07;
    const raio = L * 0.035;

    ctx.clearRect(0, 0, L, A);

    /* fundo arredondado */
    ctx.fillStyle = d.destacado ? 'rgba(30, 62, 60, 0.96)' : 'rgba(14, 18, 25, 0.93)';
    ctx.beginPath();

    /* roundRect é recente; em navegador antigo desenhamos um
       retângulo comum em vez de deixar a página quebrar. */
    if (ctx.roundRect) {
      ctx.roundRect(0, 0, L, A, raio);
    } else {
      ctx.rect(0, 0, L, A);
    }

    ctx.fill();

    /* borda */
    ctx.strokeStyle = d.destacado ? '#3ED0C0' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = d.destacado ? L * 0.012 : L * 0.006;
    ctx.stroke();

    const fonte = '"Segoe UI", Roboto, Arial, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = d.centralizar ? 'center' : 'left';
    const x = d.centralizar ? L / 2 : margem;

    let y = margem;

    /* título

       Também quebrado em linhas. Antes era desenhado de uma vez
       só, e um título mais longo que o painel — "Nível 3 de 5 —
       Movimento do estímulo" na tela de um celular — saía pela
       borda e era cortado no meio da palavra. */
    if (d.titulo) {
      const tamanhoTitulo = A * 0.15;
      ctx.font = '600 ' + tamanhoTitulo + 'px ' + fonte;
      ctx.fillStyle = '#3ED0C0';

      const linhasTitulo = this.quebrarEmLinhas(d.titulo, L - margem * 2);
      linhasTitulo.forEach((linha) => {
        ctx.fillText(linha, x, y);
        y += tamanhoTitulo * 1.25;
      });

      y += tamanhoTitulo * 0.3;
    }

    /* corpo */
    if (d.texto) {
      /* Sem título, o painel é um botão: o texto é a única coisa
         dentro dele e pode ocupar boa parte da altura. Com
         título, é um painel de leitura e precisa caber em várias
         linhas. Daí a diferença grande entre os dois valores. */
      let tamanhoTexto = d.titulo ? A * 0.135 : A * 0.36;
      ctx.font = '400 ' + tamanhoTexto + 'px ' + fonte;
      ctx.fillStyle = '#ECF1F8';

      let linhas = this.quebrarEmLinhas(d.texto, L - margem * 2);
      let alturaLinha = tamanhoTexto * 1.35;

      /* TEXTO QUE NÃO CABE

         Como a letra acompanha a altura do painel, um texto longo
         não cabe em painel nenhum: aumentar o painel aumenta a
         letra junto. A última linha simplesmente saía pela borda
         — foi o que aconteceu com a ajuda do VR Box.

         Então, se não couber, a letra diminui um pouco de cada
         vez até caber, com um piso de 60% do tamanho normal para
         continuar legível. */
      {
        /* vale também para os botões: com a letra maior, "Próximo
           nível" pode quebrar em duas linhas, e elas precisam caber */
        const disponivel = d.titulo ? A - y - margem : A * 0.88;
        const minimo = tamanhoTexto * 0.6;
        while (linhas.length * alturaLinha > disponivel && tamanhoTexto > minimo) {
          tamanhoTexto = tamanhoTexto * 0.94;
          ctx.font = '400 ' + tamanhoTexto + 'px ' + fonte;
          linhas = this.quebrarEmLinhas(d.texto, L - margem * 2);
          alturaLinha = tamanhoTexto * 1.35;
        }
      }

      /* sem título, o texto fica centralizado na vertical
         (é o caso dos botões) */
      if (!d.titulo) {
        y = (A - linhas.length * alturaLinha) / 2;
      }

      linhas.forEach((linha) => {
        ctx.fillText(linha, x, y);
        y += alturaLinha;
      });
    }

    /* avisa o Three.js que a imagem mudou e precisa ser reenviada
       para a placa de vídeo */
    this.textura.needsUpdate = true;
  },

  remove: function () {
    this.el.removeObject3D('mesh');
    this.textura.dispose();
    this.material.dispose();
  }

});
