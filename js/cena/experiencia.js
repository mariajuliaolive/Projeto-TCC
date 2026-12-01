/* =========================================================
   EXPERIÊNCIA — lê a escolha feita em selecao.html, monta a
   cena e controla o HUD.
   Depende de dados.js (ANIMAIS, NIVEIS), carregado antes.
   ========================================================= */

/* ---------- elementos da cena ---------- */
const cena = document.querySelector('#cena');
const camera = document.querySelector('#camera');
const mira = document.querySelector('#mira');
const cenarioEl = document.querySelector('#cenario');
const animaisEl = document.querySelector('#animais');
const somAmbiente = document.querySelector('#somAmbiente');
const rig = document.querySelector('#rig');

/* ---------- a interface, que vive dentro da cena 3D ----------

   Não há mais HUD em HTML. Toda a informação — nível, instrução,
   tempo, desconforto relatado — é objeto da
   cena, desenhado em canvas e usado como textura.

   Sobraram em HTML apenas duas coisas, e as duas por bom motivo:
   o controle de andar, que precisa ser uma superfície de toque de
   verdade, e o botão de entrar em Realidade Virtual, que é criado
   pelo próprio A-Frame. */
const consoleCena = document.querySelector('#consoleCena');
const painelConsole = document.querySelector('#painelConsole');
const avisoAbertura = document.querySelector('#avisoAbertura');
const painelAjuda = document.querySelector('#painelAjuda');
const escalaAnsiedade = document.querySelector('#escalaAnsiedade');
const botoesEscala = document.querySelector('#botoesEscala');
const tituloEscala = document.querySelector('#tituloEscala');

const btn3dProximo = document.querySelector('#btn3dProximo');
const btn3dSom = document.querySelector('#btn3dSom');
const btn3dAjuda = document.querySelector('#btn3dAjuda');
const btn3dAnsiedade = document.querySelector('#btn3dAnsiedade');
const btn3dReiniciar = document.querySelector('#btn3dReiniciar');
const btn3dSair = document.querySelector('#btn3dSair');

const ponteiro = document.querySelector('#ponteiro');
const maoEsquerda = document.querySelector('#maoEsquerda');
const maoDireita = document.querySelector('#maoDireita');

/* =========================================================
   1. LER A ESCOLHA QUE VEIO NA URL
   Exemplo: experiencia.html?animal=aranha&nivel=2
   ========================================================= */
const parametros = new URLSearchParams(window.location.search);

const animal = buscarAnimal(parametros.get('animal'));
let nivel = buscarNivel(parametros.get('nivel'));

/* ---------------------------------------------------------
   Sem escolha válida não há experiência: volta para a seleção.

   Atenção: window.location.replace() NÃO interrompe o script.
   O navegador só troca de página depois que o código atual
   termina de rodar. Por isso o resto precisa ficar dentro de
   uma função, chamada apenas quando a escolha é válida.
   --------------------------------------------------------- */
if (!animal || !nivel) {
  window.location.replace('selecao.html');
} else {
  iniciarExperiencia();
}

function iniciarExperiencia() {

  /* =========================================================
     2. ESTADO DA SESSÃO

     O que antes era escrito direto no HUD em HTML agora vive em
     variáveis, e o console da cena lê daqui. A diferença importa:
     o texto deixou de morar no documento e passou a morar no
     programa, o que é o certo quando a mesma informação precisa
     aparecer em dois lugares (o console e o aviso de abertura).
     ========================================================= */
  let tempoTexto = '00:00';
  let desconfortoTexto = '';

  /* =========================================================
     A SESSÃO DE PESQUISA

     Uma passagem por um nível é uma sessão. Quem percorre os
     cinco níveis gera cinco sessões. A troca de nível acontece
     na mesma página (ver trocarNivel): fecha-se uma sessão e
     abre-se outra, sem recarregar e sem sair do modo VR.

     A sessão é aberta mesmo sem cadastro. Sem participante ela
     não vai para o banco — o campo fica vazio e a linha seria
     recusada — mas continua no navegador, e é o que permite
     você testar ajustes e ver as medidas sem precisar se
     cadastrar antes. */
  const comoEstouUsando = MODO_VRBOX
    ? 'vrbox'
    : AFRAME.utils.device.checkHeadsetConnected()
      ? 'oculos'
      : (AFRAME.utils.device.isMobile() ? 'celular' : 'computador');

  /* =========================================================
     MODO VR BOX (ver vrbox.js)

     "preparar" só vem no primeiro nível, quando a pessoa ainda
     está colocando o celular na caixa. Nos outros, ela já está
     de óculos.
     ========================================================= */
  const preparandoVrbox = MODO_VRBOX && parametros.get('preparar') === '1';

  if (MODO_VRBOX) {
    cena.setAttribute('modo-vrbox', {
      separacao: Number(parametros.get('sep')) || 0.5,
      controle: parametros.get('controle') === '1'
    });
  }

  /* O endereço de um nível, mantendo o modo em que se está.
     Sem isso, "Próximo nível" levaria para fora do VR Box. */
  function enderecoDoNivel(numero) {
    let endereco = `experiencia.html?animal=${animal.id}&nivel=${numero}`;
    if (MODO_VRBOX) {
      endereco += '&vrbox=1';
      if (parametros.get('sep')) {
        endereco += '&sep=' + encodeURIComponent(parametros.get('sep'));
      }
      /* quem já usou o controle aqui continua com ele no próximo */
      const modo = cena.components['modo-vrbox'];
      if ((modo && modo.temControle) || parametros.get('controle') === '1') {
        endereco += '&controle=1';
      }
    }
    return endereco;
  }

  let sessao = Armazenamento.abrirSessao(
    animal.id, nivel.numero, comoEstouUsando);

  /* O instante de cada evento é medido a partir daqui, e não
     pelo relógio da tela: o contador de segundos só é criado
     mais adiante no arquivo, e um evento disparado antes disso
     quebraria a página. Este também é mais preciso. */
  let inicioSessao = performance.now();

  function marcar(tipo, dado) {
    Armazenamento.gravarEvento(sessao, tipo, dado,
      performance.now() - inicioSessao);
  }

  let tocouNoAnimal = false;
  let primeiroDesconforto = null;
  let ultimoDesconforto = null;
  let maiorDesconforto = null;
  let relatosDeDesconforto = 0;
  let sessaoFechada = false;

  /* =========================================================
     3. MONTAR O CENÁRIO

     Cada animal tem o ambiente onde ele seria encontrado de
     verdade. A função devolve os limites do lugar, para os
     animais não atravessarem paredes nem sumirem atrás do muro.
     ========================================================= */
  const cenario = montarCenario(animal.cenario, cenarioEl);
  const limites = cenario.limites;

  /* De onde os animais desta espécie podem sair: cada ponto de
     entrada diz quem cabe nele (atrás de um quadro, só a
     aranha; de baixo do sofá, só o rato). */
  const entradas = cenario.esconderijos.filter(function (e) {
    return !e.especies || e.especies.indexOf(animal.id) !== -1;
  });

  /* os pontos do chão onde o rato entra e sai sozinho, depois
     de já ter aparecido (ver comportamentos.js) */
  const pontosNoChao = entradas
    .filter(function (e) { return e.posicao && !e.porta; })
    .map(function (e) { return e.posicao; });

  /* obstáculos do cenário, mais os que esta página acrescentar */
  const obstaculos = (cenario.obstaculos || []).slice();

  /* =========================================================
     4. ONDE E QUANDO CADA ANIMAL APARECE

     A progressão dos níveis acontece em três dimensões: os
     animais chegam mais PERTO, são em maior NÚMERO e se movem
     com mais RITMO (dados.js).

     A DISTÂNCIA DO NÍVEL é a menor distância a que um animal
     chega da pessoa por conta própria (comportamentos.js). Ela
     não fixa onde cada um fica: os animais andam pela cena.

     NINGUÉM É PROCURADO. Parte dos animais já está na cena
     quando o nível começa; os outros APARECEM em instantes
     combinados, vindos de um lugar do cenário (do armário, de
     baixo do sofá, de trás da geladeira, do fundo do quintal,
     do teto). Os instantes e os lugares são sorteados com
     semente: todos os participantes veem a mesma sequência no
     mesmo nível, e a comparação entre eles continua valendo.
     ========================================================= */
  let distancia = distanciaDoNivel(animal, nivel);
  let quantidade = quantidadeDoNivel(animal, nivel);

  /* O tamanho com que o animal aparece não é o tamanho real: é o
     real multiplicado pela escala de apresentação, declarada em
     dados.js. Sem isso, os animais pequenos ficam invisíveis. */
  const tamanho = tamanhoApresentado(animal);

  /* Sorteio com semente: o mesmo nível monta sempre igual.
     Sem isso, dois participantes veriam disposições diferentes
     e a comparação entre eles perderia sentido. */
  function sorteador(semente) {
    let estado = semente;
    return function (minimo, maximo) {
      estado = (estado * 1103515245 + 12345) % 2147483648;
      return minimo + (estado / 2147483648) * (maximo - minimo);
    };
  }

  let sorteia = sorteador(nivel.numero * 7919 + animal.id.length * 131);
  const separacao = Math.max(tamanho * 2.2, 0.35);

  /* Quantos já estão na cena quando o nível começa.

     cobra    todas: a presença dela é parte do lugar, no chão
              da mata, e não um susto
     nível 1  nenhum (salvo a cobra): o único animal APARECE
     aranha   nenhuma nos níveis 1 e 2; 30% a partir do 3, já
              nas paredes e no teto
     sapo     um terço; os outros chegam pulando do fundo
     rato e barata  metade */
  function quantosPresentes() {
    if (animal.id === 'cobra' || entradas.length === 0) {
      return quantidade;
    }
    if (nivel.numero === 1) {
      return 0;
    }
    const fracao = {
      aranha: nivel.numero >= 3 ? 0.3 : 0,
      sapo: 0.5,
      rato: 0.5,
      barata: 0.5
    }[animal.id];
    return Math.round(quantidade * (fracao === undefined ? 0.5 : fracao));
  }

  /* Os que já estão na cena: espalhados num arco à frente,
     SEMPRE fora do raio do nível, dentro do cenário e sem se
     sobrepor. */
  function posicoesDosPresentes(quantos) {
    if (animal.id === 'sapo') {
      return posicoesEspalhadas(quantos);
    }
    const posicoes = [];
    for (let i = 0; i < quantos; i++) {
      let melhor = null;
      for (let tentativa = 0; tentativa < 40; tentativa++) {
        /* o primeiro fica à frente; o arco abre com o nível */
        const abertura = i === 0 ? 12 : 40 + nivel.numero * 16;
        const angulo = sorteia(-abertura, abertura) * Math.PI / 180;
        const folga = separacao * Math.sqrt(quantidade);
        const raio = sorteia(distancia * 1.05, distancia * 1.5 + folga);
        const x = Math.sin(angulo) * raio;
        const z = -Math.cos(angulo) * raio;

        if (Math.abs(x) > limites.x || z < limites.zMin || z > -0.55) {
          continue;
        }
        const colide = posicoes.some(function (p) {
          return Math.hypot(p.x - x, p.z - z) < separacao;
        });
        if (!colide) { melhor = { x: x, z: z }; break; }
        if (!melhor) { melhor = { x: x, z: z }; }
      }
      if (melhor) { posicoes.push(melhor); }
    }
    return posicoes;
  }

  /* SAPOS: espalhados pelo quintal todo, e não num arco à frente.
     Cada novo sapo vai para o ponto, entre 30 sorteados, mais
     longe dos que já foram postos (amostragem do "ponto mais
     distante"): ficam em regiões diferentes do gramado, à esquerda,
     à direita, perto e no fundo, sempre fora da distância do nível
     e longe do tanque e do varal. */
  function posicoesEspalhadas(quantos) {
    const posicoes = [];
    const obstaculos = cenario.obstaculos || [];
    for (let i = 0; i < quantos; i++) {
      let melhor = null;
      let maiorFolga = -1;
      for (let tentativa = 0; tentativa < 30; tentativa++) {
        const x = sorteia(-limites.x, limites.x);
        const z = sorteia(limites.zMin + 0.4, -distancia * 1.05 - 0.3);
        if (Math.hypot(x, z) < distancia * 1.05) {
          continue;
        }
        if (obstaculos.some(function (o) { return Math.hypot(o.x - x, o.z - z) < o.raio + 0.3; })) {
          continue;
        }
        /* o primeiro fica à frente, à vista */
        const folga = i === 0
          ? -Math.abs(x)
          : Math.min.apply(null, posicoes.map(function (p) { return Math.hypot(p.x - x, p.z - z); }));
        if (folga > maiorFolga) {
          maiorFolga = folga;
          melhor = { x: x, z: z };
        }
      }
      if (melhor) { posicoes.push(melhor); }
    }
    return posicoes;
  }

  /* Os que aparecem: em que instante (segundos de cena depois
     de o nível começar). O primeiro aos 4 s; os demais
     espalhados pelos 40 s seguintes, com um pequeno desvio
     sorteado para não virem em compasso. */
  const PRIMEIRA_APARICAO = 4;

  function instantesDeAparicao(quantos) {
    const passo = quantos > 1 ? Math.min(8, 40 / quantos) : 0;
    const instantes = [];
    for (let k = 0; k < quantos; k++) {
      instantes.push(PRIMEIRA_APARICAO + k * passo + (k ? sorteia(0, passo * 0.5) : 0));
    }
    return instantes;
  }

  /* A ordem em que os pontos de entrada são usados, sorteada.
     A aranha sai PRIMEIRO do aparador: é a aparição do nível 1,
     a porta que se abre sozinha. */
  /* embaralhamento de Fisher-Yates com o sorteio de semente:
     "sort" com comparação aleatória daria ordens diferentes em
     navegadores diferentes */
  function ordenarEntradas() {
    const ordem = entradas.slice();
    for (let i = ordem.length - 1; i > 0; i--) {
      const j = Math.floor(sorteia(0, i + 1)) % (i + 1);
      const troca = ordem[i];
      ordem[i] = ordem[j];
      ordem[j] = troca;
    }
    if (animal.id === 'aranha') {
      ordem.sort(function (a, b) {
        return (b.porta ? 1 : 0) - (a.porta ? 1 : 0);
      });
    }
    return ordem;
  }
  let ordemDasEntradas = ordenarEntradas();
  let proximaEntrada = 0;

  /* Escolhida NA HORA de aparecer: a primeira, na ordem, que
     esteja fora do raio do nível em volta de onde a pessoa está
     AGORA. Se nenhuma estiver, a mais distante. */
  const posCameraAgora = new AFRAME.THREE.Vector3();

  function distanciaAteAPessoa(x, z) {
    camera.object3D.getWorldPosition(posCameraAgora);
    return Math.hypot(x - posCameraAgora.x, z - posCameraAgora.z);
  }

  function pontoDaEntrada(entrada) {
    if (entrada.superficie) {
      return pontoNaSuperficie(cenario.superficies, entrada.superficie.sup,
                               entrada.superficie.u, entrada.superficie.v);
    }
    return { x: entrada.posicao.x, y: 0, z: entrada.posicao.z };
  }

  function escolherEntrada() {
    let maisDistante = null;
    let maior = -1;
    for (let i = 0; i < ordemDasEntradas.length; i++) {
      const entrada = ordemDasEntradas[(proximaEntrada + i) % ordemDasEntradas.length];
      /* a barata não sai atravessando uma porta de armário fechada:
         os armários são dela só quando a pessoa abre a porta */
      if (animal.id === 'barata' && entrada.porta) {
        const componente = entrada.porta.components['porta-armario'];
        if (!componente || !componente.aberta) {
          continue;
        }
      }
      const ponto = pontoDaEntrada(entrada);
      const d = distanciaAteAPessoa(ponto.x, ponto.z);
      if (d >= distancia) {
        proximaEntrada = (proximaEntrada + i + 1) % ordemDasEntradas.length;
        return entrada;
      }
      if (d > maior) { maior = d; maisDistante = entrada; }
    }
    return maisDistante;
  }

  /* =========================================================
     BARATAS NOS ARMÁRIOS (cozinha, Níveis 2 a 5)

     Cerca de 30% das baratas do nível (no máximo 8) ficam nos
     armários de baixo: em até 3 portas sorteadas, a primeira de
     cada porta pousada NA FRENTE da porta, à vista, e as outras
     DENTRO, ocultas. Ficam paradas, esperando (comportamentos.js,
     estado "espreita"). Quando a pessoa abre a porta (evento
     "porta-aberta" de descoberta.js), as daquela porta reagem: a
     da frente pula no chão e sai correndo quase na hora; as de
     dentro saem pela abertura uma a uma, cada uma com o seu
     atraso, a sua direção (num leque à frente do armário), a sua
     distância e a sua pressa, que depende do papel (a "rapida"
     dispara, a "lenta" sai andando). Depois seguem a vida; algumas
     mudam de rumo logo ao sair.

     O Nível 1 fica de fora: é o primeiro contato, com um animal
     só, igual para todos.
     ========================================================= */
  function baratasDosArmarios() {
    if (animal.id !== 'barata' || nivel.numero < 2) {
      return [];
    }
    const portas = [];
    entradas.forEach(function (e) {
      if (e.porta && e.posicao && portas.every(function (p) { return p.porta !== e.porta; })) {
        portas.push({ porta: e.porta, x: e.posicao.x, z: e.posicao.z });
      }
    });
    if (!portas.length) {
      return [];
    }
    /* as portas, em ordem sorteada */
    for (let i = portas.length - 1; i > 0; i--) {
      const j = Math.floor(sorteia(0, i + 1)) % (i + 1);
      const t = portas[i]; portas[i] = portas[j]; portas[j] = t;
    }
    const quantas = Math.min(8, Math.max(1, Math.round(quantidade * 0.3)));
    const usadas = portas.slice(0, Math.min(3, Math.ceil(quantas / 2), portas.length));
    const lista = [];
    for (let k = 0; k < quantas; k++) {
      const p = usadas[k % usadas.length];
      const naPorta = k < usadas.length;
      lista.push({
        porta: p.porta, x: p.x, z: p.z + sorteia(-0.3, 0.3),
        modo: naPorta ? 'porta' : 'dentro',
        /* na frente da porta: u ao longo do armário, v na altura */
        u: -(p.z + sorteia(-0.3, 0.3)), v: sorteia(0.25, 0.7)
      });
    }
    return lista;
  }

  /* um ponto de chegada, à frente do armário, num leque */
  function saidaDoArmario(z) {
    const obstaculos = cenario.obstaculos || [];
    for (let tentativa = 0; tentativa < 20; tentativa++) {
      const angulo = sorteia(-1.2, 1.2);
      const longe = sorteia(0.7, 2.4);
      const x = Math.min(limites.x + 0.6, -1.7 + Math.cos(angulo) * longe);
      const zz = Math.max(limites.zMin, Math.min(-0.7, z + Math.sin(angulo) * longe));
      if (!obstaculos.some(function (o) { return Math.hypot(o.x - x, o.z - zz) < o.raio + 0.2; })) {
        return { x: x, z: zz };
      }
    }
    return { x: -1.0, z: z };
  }

  /* a porta abriu: reagem as baratas dela */
  function portaAbriu(porta) {
    const daPorta = copias.filter(function (c) {
      const vida = c.raiz.components['vida-animal'];
      return c.plano.armario && c.plano.armario.porta === porta && vida && vida.estado === 'espreita';
    });
    if (!daPorta.length) {
      return;
    }
    marcar('armario-aberto', { baratas: daPorta.length });
    const medidorAgora = oMedidor();
    if (medidorAgora) {
      medidorAgora.abrirReacao('armario', porta.object3D, 4);
    }
    let espera = 0;
    daPorta.forEach(function (copia) {
      const indice = copias.indexOf(copia);
      const naPorta = copia.plano.armario.modo === 'porta';
      const vida = copia.raiz.components['vida-animal'];
      /* a da frente reage logo; as de dentro, uma depois da outra */
      espera += naPorta ? sorteia(0.05, 0.3) : sorteia(0.35, 1.1);
      const pressa = { rapido: sorteia(1.5, 1.9), lento: sorteia(0.6, 0.85), hesitante: sorteia(0.8, 1.0) }[vida.papel]
        || sorteia(1.0, 1.4);
      const correndo = pressa > 0.95 && sorteia(0, 1) < 0.85;
      const alvo = saidaDoArmario(copia.plano.armario.z);
      const quando = espera;
      setTimeout(function () {
        if (copias.indexOf(copia) === -1) {
          return;   // o nível mudou nesse meio-tempo
        }
        const ok = naPorta ? vida.pularDaPorta(alvo, pressa, correndo) : vida.sairDeDentro(alvo, pressa, correndo);
        if (!ok) {
          return;
        }
        if (!naPorta) {
          const medidor = oMedidor();
          if (medidor) {
            medidor.registrarAparicao(copia.raiz);
          }
          marcar('animal-apareceu', { indice: indice, de: 'armario-aberto',
            distancia: +distanciaAteAPessoa(copia.raiz.object3D.position.x, copia.raiz.object3D.position.z).toFixed(2) });
        }
        marcar('saiu-do-armario', { indice: indice, de: naPorta ? 'porta' : 'dentro',
          atraso: +quando.toFixed(2), pressa: +pressa.toFixed(2), correndo: correndo });
      }, quando * 1000);
    });
  }

  /* cada porta é ouvida uma vez só (elas ficam na cena entre os
     níveis; quem reage é decidido na hora, pelas cópias atuais) */
  document.querySelectorAll('[porta-armario]').forEach(function (porta) {
    if (!porta.__ouvindoBaratas) {
      porta.__ouvindoBaratas = true;
      porta.addEventListener('porta-aberta', function () { portaAbriu(porta); });
    }
  });

  /* =========================================================
     5. AJUSTAR UM MODELO 3D CARREGADO

     a) Escala imprevisível: cada arquivo vem numa unidade
        diferente. Medimos o modelo e calculamos o fator que o
        leva ao tamanhoReal declarado em dados.js.

     b) Origem em lugar qualquer: medimos onde fica a base e
        deslocamos para ela encostar no chão.

     c) Pose imprevisível: a maior dimensão do modelo nem sempre
        é a que o tamanhoReal descreve. A cobra vem empinada, e
        escalar pela maior dimensão a deixaria com 1,2 m de
        ALTURA. Por isso cada animal diz, em dados.js, a qual
        dimensão o tamanho dele se refere.
     ========================================================= */
  function dimensaoDeReferencia(medidas, medida) {
    if (medida === 'altura')       return medidas.y;
    if (medida === 'largura')      return medidas.x;
    if (medida === 'profundidade') return medidas.z;
    return Math.max(medidas.x, medidas.y, medidas.z);   // 'maior'
  }

  let jaRegistrouMedida = false;

  /* O arquivo da cobra traz DUAS cobras, lado a lado, cada uma
     com o seu esqueleto. Era por isso que elas apareciam sempre
     aos pares. Ficam todas as peças da primeira; as da segunda
     são escondidas — e deixam de ser atingidas pelo raio da mira,
     que no Three.js não liga para o que está invisível. */
  function manterUmaArmacao(objeto) {
    const malhas = [];
    objeto.traverse(function (o) {
      if (o.isSkinnedMesh) { malhas.push(o); }
    });
    if (malhas.length < 2) {
      return;
    }
    const esqueletoQueFica = malhas[0].skeleton;
    malhas.forEach(function (malha) {
      if (malha.skeleton !== esqueletoQueFica) {
        malha.visible = false;
        malha.raycast = function () {};
      }
    });
  }

  /* A caixa do que está VISÍVEL. A do Three.js conta também o
     que está escondido, e a cobra seria medida com duas. */
  function caixaVisivel(objeto) {
    const caixa = new AFRAME.THREE.Box3();
    objeto.updateMatrixWorld(true);
    objeto.traverseVisible(function (o) {
      if (o.isMesh) { caixa.expandByObject(o); }
    });
    return caixa;
  }

  function ajustarModelo(elemento, tamanhoAlvo) {
    const objeto = elemento.getObject3D('mesh');
    if (!objeto) {
      return;
    }

    if (animal.umaArmacao) {
      manterUmaArmacao(objeto);
    }

    const caixa = caixaVisivel(objeto);
    const medidas = new AFRAME.THREE.Vector3();
    caixa.getSize(medidas);

    const referencia = dimensaoDeReferencia(medidas, animal.medida);
    if (referencia === 0) {
      return;
    }

    const fator = tamanhoAlvo / referencia;
    elemento.setAttribute('scale', `${fator} ${fator} ${fator}`);

    /* A base encosta no chão, e o centro do corpo fica no centro
       da raiz. Sem centralizar, um animal que anda giraria em
       volta de um ponto fora dele — e a cobra que sobra, das
       duas do arquivo, ficaria de lado. As contas descontam onde
       a raiz está, porque a caixa é medida no mundo. */
    const origem = new AFRAME.THREE.Vector3();
    elemento.object3D.getWorldPosition(origem);
    const centro = new AFRAME.THREE.Vector3();
    caixa.getCenter(centro);

    const baseY = (caixa.min.y - origem.y) * fator;
    const desvioX = (centro.x - origem.x) * fator;
    const desvioZ = (centro.z - origem.z) * fator;
    elemento.setAttribute('position', `${-desvioX} ${-baseY} ${-desvioZ}`);

    /* o registro sai uma vez só: são até quinze cópias do mesmo
       modelo, e quinze linhas iguais no console não ajudam */
    if (!jaRegistrouMedida) {
      jaRegistrouMedida = true;
      console.log(
        `Modelo medido: ${medidas.x.toFixed(2)} x ${medidas.y.toFixed(2)} x ` +
        `${medidas.z.toFixed(2)} unidades (medida: ${animal.medida || 'maior'}). ` +
        `Fator aplicado: ${fator.toFixed(4)}`
      );
    }
  }

  /* =========================================================
     6. RESPIRAÇÃO DE QUEM NÃO TEM ANIMAÇÃO

     Todos os animais andam (comportamentos.js). Os que tocam a
     animação do arquivo mexem as patas enquanto andam; os que
     ficaram sem ela (ver LIMITE_ANIMADOS) ganham ao menos um
     balanço lento de respiração, para não deslizarem como
     estátuas. Cada um com uma defasagem própria.
     ========================================================= */
  /* A COR DO ANIMAL (dados.js, animal.recolorir)

     O sapo do arquivo é verde como a grama do quintal e quase
     some nela. O material do corpo ("Green") recebe uma das cores
     de sapo-cururu da lista, uma por cópia, e perde o brilho
     metálico, que o escurecia. As outras partes (barriga, olhos,
     boca) ficam como estão. O material é CLONADO: o A-Frame
     reaproveita o mesmo modelo entre as cópias, e mudar o original
     pintaria todas iguais. */
  function recolorir(modelo, indice) {
    const regra = animal.recolorir;
    const objeto = modelo.getObject3D('mesh');
    if (!regra || !objeto) {
      return;
    }
    const cor = regra.cores[indice % regra.cores.length];
    objeto.traverse(function (no) {
      if (!no.isMesh) {
        return;
      }
      const trocar = function (material) {
        if (!material || material.name !== regra.material) {
          return material;
        }
        const novo = material.clone();
        novo.color.set(cor);
        if (regra.metalico !== undefined) { novo.metalness = regra.metalico; }
        if (regra.aspereza !== undefined) { novo.roughness = regra.aspereza; }
        return novo;
      };
      no.material = Array.isArray(no.material) ? no.material.map(trocar) : trocar(no.material);
    });
  }

  function aplicarRespiracao(giro, indice) {
    giro.setAttribute('animation__respirar', {
      property: 'position',
      from: '0 0 0',
      to: '0 ' + (tamanho * 0.04) + ' 0',
      dir: 'alternate',
      loop: true,
      dur: 2400,
      delay: indice * 260,
      easing: 'easeInOutSine'
    });
  }

  /* =========================================================
     7. CRIAR O GRUPO DE ANIMAIS

     Cada cópia repete a estrutura de camadas de sempre. Não
     clonamos o modelo carregado: pedimos o arquivo de novo para
     cada uma. O navegador guarda o arquivo em cache, então ele é
     baixado uma vez só, mas cada cópia ganha o seu próprio
     esqueleto — sem isso as animações se atropelariam.
     ========================================================= */
  const copias = [];

  /* Quantas cópias tocam a animação do arquivo. Cada modelo
     animado recalcula a posição de cada osso a cada quadro; as
     demais andam do mesmo jeito, mas na pose parada. */
  const LIMITE_ANIMADOS = 16;

  /* Até onde a mão alcança, no Nível 5: tocar exige estar a
     menos disto do animal (no plano do chão, como as métricas).
     Sem esta regra, no celular e no VR Box, só OLHAR para um
     animal por 1,5 s contaria como tocá-lo. */
  const ALCANCE_DO_TOQUE = 1.0;

  let toques = 0;

  /* Quem selecionou pelo olhar demorado: o cursor tira o estado
     "cursor-fusing" no exato instante em que dispara o clique. */
  let fimDoOlharDemorado = -Infinity;
  mira.addEventListener('stateremoved', function (evento) {
    if (evento.detail === 'cursor-fusing') {
      fimDoOlharDemorado = performance.now();
    }
  });

  /* ---------- os sons (sons.js) ---------- */
  const vozes = criarVozes(animaisEl, animal.sons || {});
  const vozesDoCenario = criarVozes(cenarioEl, entradas.some(function (e) { return e.porta; })
    ? { porta: { arquivo: 'assets/sounds/porta-armario.wav', volume: 0.7, duracao: 0.9, emissores: 1 } }
    : {});

  /* As cópias guiadas por comportamentos.js recebem a descrição
     do lugar, o jeito da espécie e as regras do nível. */
  const clipesDaVida = animal.animacoes ? {
    parado: animal.animacoes.parado,
    /* o sapo não "anda": entre um pulo e outro fica parado, e o
       pulo é tocado uma vez a cada salto */
    movendo: animal.id === 'sapo' ? animal.animacoes.parado : animal.animacoes.movendo,
    correr: animal.id === 'rato' ? 'Run' : null,
    pulo: animal.id === 'sapo' ? 'Jump' : null,
    ataque: animal.animacoes.ataque || null,
    voo: animal.animacoes.voo || null
  } : {};

  /* O som do bote, por espécie: o que já existe de cada uma. A
     aranha não tem som próprio (ver sons.js). */
  const SOM_DO_BOTE = { cobra: 'alerta', rato: 'chamado', sapo: 'chamado', barata: 'corrida' };

  /* O PAPEL de cada cópia (comportamentos.js, PAPEIS): os seis
     papéis em ordem embaralhada (com a semente do nível), repetidos
     se houver mais cópias. Assim, num nível com seis ou mais
     animais, há de todos, e nenhum par de vizinhos é igual. */
  function papelDa(indice) {
    if (!papelDa.ordem) {
      const embaralha = sorteador(nivel.numero * 2917 + animal.id.length * 53);
      const ordem = ORDEM_DOS_PAPEIS.slice();
      for (let i = ordem.length - 1; i > 0; i--) {
        const j = Math.floor(embaralha(0, i + 1)) % (i + 1);
        const t = ordem[i]; ordem[i] = ordem[j]; ordem[j] = t;
      }
      papelDa.ordem = ordem;
    }
    return papelDa.ordem[indice % papelDa.ordem.length];
  }

  function ligarVida(copia, indice, opcoes) {
    copia.raiz.__vida = Object.assign({
      especie: animal.id,
      tamanho: tamanho,
      superficies: cenario.superficies,
      obstaculos: obstaculos,
      limites: limites,
      pontos: pontosNoChao,
      modelo: copia.modelo,
      giro: copia.giro,
      clipes: clipesDaVida,
      ritmo: nivel.ritmo || 1,
      raioPessoa: distancia,
      /* segundos encarando até o bote; 0 = sem bote neste nível */
      bote: nivel.bote ? nivel.bote.observacao : 0,
      /* ir até os pés (Níveis 4 e 5); null = não vai */
      aosPes: nivel.aosPes || null,
      papel: papelDa(indice),
      sorteia: sorteador(nivel.numero * 4111 + indice * 977 + 13)
    }, opcoes);
    copia.raiz.setAttribute('vida-animal', '');
  }

  /* Uma cópia. "plano" diz como ela começa:
       { presente: true, x, z, naParede }       já na cena
       { presente: false, quando }              aparece depois */
  function criarAnimal(plano, indice) {
    const raiz = document.createElement('a-entity');
    raiz.classList.add('animal', 'clicavel');
    raiz.setAttribute('position', `${plano.x || 0} 0 ${plano.z || -distancia}`);

    /* Invisível até estar no lugar: os que vão aparecer, até a hora
       deles; os que já estão na cena, até o modelo carregar e o
       comportamento os pôr onde começam (a parede, o teto). Sem
       isso, por uma fração de segundo, a caixa provisória ficava
       no ponto inicial do chão — e as métricas contavam como
       estímulo um animal que não estava ali. */
    raiz.object3D.visible = false;

    const giro = document.createElement('a-entity');
    giro.classList.add('animalGiro');

    const reacao = document.createElement('a-entity');
    reacao.classList.add('animalReacao');

    const modelo = document.createElement('a-entity');
    modelo.classList.add('animalModelo');
    modelo.setAttribute('rotation', animal.rotacao);

    const apoio = document.createElement('a-box');
    apoio.classList.add('animalApoio');
    apoio.setAttribute('color', '#3A3F4B');
    apoio.setAttribute('opacity', 0.95);
    apoio.setAttribute('width', tamanho);
    apoio.setAttribute('height', tamanho * 0.4);
    apoio.setAttribute('depth', tamanho * 0.4);
    apoio.setAttribute('position', '0 ' + (tamanho * 0.2) + ' 0');

    reacao.appendChild(modelo);
    reacao.appendChild(apoio);
    giro.appendChild(reacao);
    raiz.appendChild(giro);
    animaisEl.appendChild(raiz);

    const usaAnimacao = Boolean(animal.animacoes) && indice < LIMITE_ANIMADOS;
    if (usaAnimacao) {
      /* cada cópia começa a animação num ponto diferente do ciclo:
         sem isso, todas ondulam em compasso, como clones */
      modelo.setAttribute('animador', { clipe: animal.animacoes.parado, fase: (indice * 0.618034) % 1 });
    }

    const copia = { raiz: raiz, giro: giro, reacao: reacao, modelo: modelo, apoio: apoio,
                    plano: plano, pronta: false, aparecerAoFicarPronta: false };

    function darVida() {
      if (!usaAnimacao) {
        aplicarRespiracao(giro, indice);
      }
      if (plano.armario) {
        /* barata do armário: na porta (à vista) ou dentro (oculta),
           esperando a porta abrir */
        const a = plano.armario;
        if (a.modo === 'porta') {
          ligarVida(copia, indice, { inicio: { sup: 'armario', u: a.u, v: a.v },
                                     rumoInicial: sorteia(-Math.PI, Math.PI), noArmario: a });
          raiz.object3D.visible = true;
        } else {
          ligarVida(copia, indice, { oculto: true, rumoInicial: sorteia(-0.6, 0.6), noArmario: a });
        }
      } else if (plano.presente) {
        /* parte das aranhas e baratas já está na parede ou no teto */
        const sobeParede = (animal.id === 'aranha' || animal.id === 'barata')
          && sorteia(0, 1) < (animal.id === 'aranha' ? 0.6 : 0.35);
        ligarVida(copia, indice, { comecarNaParede: sobeParede });
        raiz.object3D.visible = true;
      } else {
        ligarVida(copia, indice, plano.vida);
      }
      copia.pronta = true;
      if (copia.aparecerAoFicarPronta) {
        aparecer(copia, indice);
      }
    }

    modelo.addEventListener('model-loaded', function () {
      ajustarModelo(modelo, tamanho);
      recolorir(modelo, indice);
      apoio.setAttribute('visible', false);
      darVida();
    });

    modelo.addEventListener('model-error', function () {
      if (indice === 0) {
        console.warn(
          `Modelo não encontrado: ${animal.modelo}. ` +
          'Mostrando a caixa provisória. Coloque o arquivo .glb em assets/models/.'
        );
      }
      darVida();
    });

    modelo.setAttribute('gltf-model', 'url(' + animal.modelo + ')');

    /* ---------- o som do que o animal faz ---------- */
    raiz.addEventListener('vida-som', function (evento) {
      const tipo = evento.detail.tipo;
      if (tipo === 'bote') {
        /* o bote toca mesmo que o mesmo som tenha tocado há pouco:
           é o som que acompanha o movimento */
        if (SOM_DO_BOTE[animal.id]) {
          vozes.tocar(SOM_DO_BOTE[animal.id], raiz.object3D, true);
        }
        return;
      }
      vozes.tocar(tipo, raiz.object3D, tipo === 'voo');
    });

    /* bote e passagem perto do rosto (comportamentos.js): cada
       início e fim vira um evento da sessão, com a distância */
    raiz.addEventListener('animal-bote', function (evento) {
      marcar('bote', Object.assign({ indice: indice }, evento.detail));
    });
    raiz.addEventListener('animal-passagem', function (evento) {
      marcar('passagem-rosto', Object.assign({ indice: indice }, evento.detail));
    });
    /* ida até os pés (início, chegada e fim) e o momento em que o
       animal percebe que está sendo encarado */
    raiz.addEventListener('animal-pes', function (evento) {
      marcar('aos-pes', Object.assign({ indice: indice }, evento.detail));
    });
    raiz.addEventListener('animal-encarado', function (evento) {
      marcar('encarado', Object.assign({ indice: indice }, evento.detail));
    });

    /* ---------- tocar no animal (Nível 5) ---------- */
    raiz.addEventListener('click', function (evento) {
      if (!nivel.interacao || !raiz.object3D.visible) {
        return;
      }

      const detalhe = evento.detail || {};
      const como = detalhe.porBotao
        ? 'botao'
        : (performance.now() - fimDoOlharDemorado < 50 ? 'olhar' : 'clique');

      raiz.object3D.getWorldPosition(posDoToque);
      const alcance = distanciaAteAPessoa(posDoToque.x, posDoToque.z);

      if (alcance > ALCANCE_DO_TOQUE) {
        marcar('toque-fora-do-alcance', {
          indice: indice, distancia: +alcance.toFixed(2), como: como
        });
        avisarRapido('Para tocar, chegue a menos de 1 metro do animal.');
        return;
      }

      /* Tocar no animal é a interação mais direta que o sistema
         permite, e só existe no Nível 5. */
      tocouNoAnimal = true;
      toques = toques + 1;
      marcar('tocou-no-animal', { indice: indice, distancia: +alcance.toFixed(2), como: como });

      const animador = modelo.components.animador;
      const temReacaoPropria = animal.animacoes && animal.animacoes.reagindo;

      if (animador && temReacaoPropria) {
        animador.tocarUmaVez(animal.animacoes.reagindo);
        return;
      }

      reacao.setAttribute('animation__reagir', {
        property: 'rotation',
        from: '0 0 0',
        to: '0 38 0',
        dir: 'alternate',
        loop: 1,
        dur: 190,
        easing: 'easeOutQuad'
      });
    });

    return copia;
  }

  const posDoToque = new AFRAME.THREE.Vector3();

  /* ---------------------------------------------------------
     APARECER

     Na hora marcada, escolhe de onde o animal sai e o põe lá,
     ainda invisível; então ele aparece. Cada aparição vira um
     evento na sessão, com o lugar e a distância até a pessoa
     naquele instante — e o medidor começa a contar quanto tempo
     ela leva para olhar para ele.
     --------------------------------------------------------- */
  function prepararEntrada(copia) {
    const entrada = escolherEntrada();
    if (!entrada) {
      return null;
    }
    const ponto = pontoDaEntrada(entrada);
    copia.raiz.object3D.position.set(ponto.x, ponto.y || 0, ponto.z);

    let vida;
    let descricao;
    if (entrada.superficie && entrada.superficie.sup === 'teto' && animal.id === 'aranha') {
      /* do teto, descendo pelo fio */
      vida = { inicio: entrada.superficie, entrada: { tipo: 'fio' } };
      descricao = 'teto';
    } else if (entrada.superficie) {
      /* de trás de um quadro, da cortina, da geladeira: sai
         andando pela parede */
      const s = entrada.superficie;
      const rumo = sorteia(-Math.PI, Math.PI);
      vida = {
        inicio: s,
        entrada: { tipo: 'andando', alvo: { u: s.u + Math.cos(rumo) * 0.7, v: s.v + Math.sin(rumo) * 0.4 } }
      };
      descricao = 'parede';
    } else if (animal.id === 'sapo') {
      /* do fundo do quintal ou do tanque, pulando: na direção de
         quem observa (até a distância do nível) ou atravessando
         a cena de um lado para o outro */
      camera.object3D.getWorldPosition(posCameraAgora);
      const dx = ponto.x - posCameraAgora.x;
      const dz = ponto.z - posCameraAgora.z;
      const norma = Math.hypot(dx, dz) || 1;
      const atravessa = sorteia(0, 1) < 0.4;
      const destino = atravessa
        ? { x: Math.max(-limites.x, Math.min(limites.x, -ponto.x * 0.8)),
            z: Math.min(-distancia - 0.3, ponto.z * 0.6) }
        : { x: posCameraAgora.x + dx / norma * (distancia + 0.3),
            z: posCameraAgora.z + dz / norma * (distancia + 0.3) };
      vida = { entrada: { tipo: 'pulando', destino: destino } };
      descricao = atravessa ? 'fundo-atravessando' : 'fundo-vindo';
    } else {
      /* de dentro do armário, de baixo do sofá, de trás do
         fogão: sai andando até um passo à frente */
      vida = { entrada: { tipo: 'andando', alvo: { u: entrada.saida.x, v: -entrada.saida.z } } };
      descricao = entrada.porta ? 'armario' : 'movel';
    }
    return { entrada: entrada, vida: vida, descricao: descricao, ponto: ponto };
  }

  function aparecer(copia, indice) {
    /* um animal de um nível que já terminou (a porta do aparador
       demora 0,7 s para abrir, e a pessoa pode ter trocado de
       nível nesse meio-tempo) não aparece no nível novo */
    if (copias.indexOf(copia) === -1) {
      return;
    }
    if (!copia.pronta) {
      copia.aparecerAoFicarPronta = true;
      return;
    }
    const vida = copia.raiz.components['vida-animal'];
    if (vida) {
      vida.aparecer();
    }
    const medidor = oMedidor();
    if (medidor) {
      medidor.registrarAparicao(copia.raiz);
    }
    const ponto = copia.preparo ? copia.preparo.ponto : copia.raiz.object3D.position;
    marcar('animal-apareceu', {
      indice: indice,
      de: copia.preparo ? copia.preparo.descricao : 'cena',
      distancia: +distanciaAteAPessoa(ponto.x, ponto.z).toFixed(2)
    });
    /* o sapo coaxa ao chegar: é assim que se percebe um sapo */
    if (animal.id === 'sapo') {
      vozes.tocar('chamado', copia.raiz.object3D);
    }
  }

  /* Na hora marcada: prepara a entrada e, se ela tem porta, abre
     a porta primeiro (com o rangido) e só então o animal sai. */
  function horaDeAparecer(copia, indice) {
    /* A entrada só é escolhida agora, com a pessoa onde está.
       Como a vida do animal nasce com a posição inicial, ela é
       recriada aqui com a entrada certa. */
    const preparo = prepararEntrada(copia);
    copia.preparo = preparo;
    if (preparo && copia.raiz.components['vida-animal']) {
      copia.raiz.removeAttribute('vida-animal');
      ligarVida(copia, indice, Object.assign({ oculto: true }, preparo.vida));
    } else if (preparo) {
      copia.plano.vida = Object.assign({ oculto: true }, preparo.vida);
    }

    const porta = preparo && preparo.entrada.porta;
    if (porta && animal.id === 'aranha') {
      const componente = porta.components['porta-armario'];
      if (componente && !componente.aberta) {
        componente.abrir();
        vozesDoCenario.tocar('porta', porta.object3D);
        marcar('porta-abriu-sozinha', { indice: indice });
      }
      setTimeout(function () { aparecer(copia, indice); }, 700);
      return;
    }
    aparecer(copia, indice);
  }

  /* ---------- montar ---------- */
  let posicoesPresentes = [];
  let instantes = [];

  function montarAnimais() {
    const noArmario = baratasDosArmarios();
    /* os armários não podem tomar todas as aparições: ao menos um
       animal ainda aparece no meio do nível (é dele a medida de
       quanto tempo a pessoa leva para notar um animal) */
    const resto = quantidade - noArmario.length;
    const presentes = Math.max(0, Math.min(quantosPresentes(), resto - (resto >= 2 && noArmario.length ? 1 : 0)));
    posicoesPresentes = posicoesDosPresentes(presentes);
    instantes = instantesDeAparicao(Math.max(0, quantidade - noArmario.length - posicoesPresentes.length));

    noArmario.forEach(function (a) {
      if (a.modo === 'porta') {
        copias.push(criarAnimal({ presente: true, armario: a, x: -1.7, z: a.z }, copias.length));
      } else {
        copias.push(criarAnimal({ presente: false, armario: a, x: a.x, z: a.z }, copias.length));
      }
    });

    posicoesPresentes.forEach(function (p) {
      copias.push(criarAnimal({ presente: true, x: p.x, z: p.z }, copias.length));
    });
    instantes.forEach(function (quando) {
      copias.push(criarAnimal({ presente: false, quando: quando, vida: { oculto: true } },
        copias.length));
    });

    console.log(
      `${copias.length} ${copias.length === 1 ? 'animal' : 'animais'} ` +
      `(${animal.nome}) no cenário "${animal.cenario}", nível ${nivel.numero}. ` +
      `Já na cena: ${posicoesPresentes.length}. Vão aparecer: ${instantes.length}.`
    );
  }

  montarAnimais();

  /* A agenda das aparições anda com o tempo de CENA (ver
     "agenda", em comportamentos.js): com o celular no bolso, ou
     a aba em segundo plano, ninguém aparece sem ser visto. Ela
     só começa quando as medidas começam (ligarMedidor). */
  rig.setAttribute('agenda', '');
  function agendarAparicoes() {
    const agenda = rig.components.agenda;
    copias.forEach(function (copia, indice) {
      if (!copia.plano.presente && !copia.plano.armario) {
        agenda.agendar(copia.plano.quando, function () {
          horaDeAparecer(copia, indice);
        });
      }
    });
    agendarPassagens(agenda);
    agendarIdasAosPes(agenda);
    agenda.ligar();
  }

  /* IDAS ATÉ OS PÉS (Níveis 4 e 5, todos os animais)

     Na hora marcada (dados.js, nível.aosPes), um animal no chão,
     livre, vai até os pés da pessoa (comportamentos.js). A
     preferência é de quem tem o papel "aproximador" e, entre os
     demais, de quem a pessoa consegue ver chegando (à frente dela,
     a até 7 m). No máximo "aoMesmoTempo" animais ao mesmo tempo.
     Se nenhum puder agora, tenta de novo em 2 s. */
  function agendarIdasAosPes(agenda) {
    const regra = nivel.aosPes;
    if (!regra) {
      return;
    }
    const sorteiaIda = sorteador(nivel.numero * 541 + 29);
    const frente = new AFRAME.THREE.Vector3();
    const ate = new AFRAME.THREE.Vector3();

    function tentar() {
      const vidas = copias.map(function (c) { return c.raiz.components['vida-animal']; })
        .filter(Boolean);
      const indo = vidas.filter(function (v) { return v.pes; }).length;
      if (indo >= (regra.aoMesmoTempo || 1)) {
        agenda.agendar(agenda.tempo + 2, tentar);
        return;
      }
      camera.object3D.getWorldPosition(posCameraAgora);
      camera.object3D.getWorldDirection(frente);   // aponta para TRÁS da câmera
      frente.set(-frente.x, 0, -frente.z).normalize();
      const nota = function (v) {
        v.el.object3D.getWorldPosition(ate);
        ate.sub(posCameraAgora).setY(0);
        const d = ate.length();
        const aFrente = d > 0 ? ate.dot(frente) / d : 0;
        return (v.papel === 'aproximador' ? 10 : 0) + (aFrente > 0.5 ? 4 : 0) + (d < 7 ? 2 : 0) - d * 0.1;
      };
      const candidatos = vidas.filter(function (v) { return v.podeIrAosPes(); })
        .sort(function (a, b) { return nota(b) - nota(a); });
      const foi = candidatos.some(function (v) { return v.irAosPes(); });
      agenda.agendar(agenda.tempo + (foi ? sorteiaIda(regra.intervalo[0], regra.intervalo[1]) : 2), tentar);
    }

    agenda.agendar(regra.primeira, tentar);
  }

  /* PASSAGENS PERTO DO ROSTO (Níveis 4 e 5, barata e aranha)

     Na hora marcada, um animal que esteja à vista e livre passa
     perto do rosto (comportamentos.js). A barata escolhida é a
     que está mais perto da pessoa; a aranha precisa estar no
     teto. Se nenhum puder agora, tenta de novo em 3 s. Depois de
     cada passagem, a seguinte é marcada para um intervalo
     sorteado (com semente, como o resto do nível). */
  function agendarPassagens(agenda) {
    const regra = nivel.passagemRosto;
    if (!regra || (animal.id !== 'barata' && animal.id !== 'aranha')) {
      return;
    }
    const sorteiaPassagem = sorteador(nivel.numero * 313 + 7);

    function tentar() {
      /* uma passagem de cada vez */
      const andamento = copias.some(function (c) {
        const vida = c.raiz.components['vida-animal'];
        return vida && vida.emPassagem();
      });
      if (andamento) {
        agenda.agendar(agenda.tempo + 3, tentar);
        return;
      }
      camera.object3D.getWorldPosition(posCameraAgora);
      const candidatas = copias
        .map(function (c) { return c.raiz.components['vida-animal']; })
        .filter(function (v) { return v && v.podePassar(); })
        .sort(function (a, b) {
          return a.distanciaDaPessoa(a.el.object3D.position)
               - b.distanciaDaPessoa(b.el.object3D.position);
        });
      const passou = candidatas.some(function (vida) { return vida.passarPeloRosto(); });
      const espera = passou
        ? sorteiaPassagem(regra.intervalo[0], regra.intervalo[1])
        : 3;
      agenda.agendar(agenda.tempo + espera, tentar);
    }

    agenda.agendar(regra.primeira, tentar);
  }

  /* =========================================================
     8. INCLINAR A CÂMERA PARA BAIXO

     Quem está em pé olha para baixo quando há algo no chão.
     Sem essa inclinação, um animal pequeno a 2 metros fica
     abaixo do campo de visão e simplesmente não aparece.

     O valor subiu de 24 para 28 graus quando os animais passaram
     a chegar mais perto: a 75 centímetros, o ângulo até o chão é
     mais fechado.

     Escrever rotation="-18 0 0" no HTML NÃO funciona: o
     componente look-controls recalcula a rotação da câmera a
     cada quadro, a partir de dois objetos internos seus.
     Para inclinar de verdade, escrevemos no objeto que ele lê.
     ========================================================= */
  const INCLINACAO_GRAUS = -28;

  function inclinarCamera(graus) {
    const controles = camera.components['look-controls'];
    if (!controles) {
      return;
    }
    controles.pitchObject.rotation.x = AFRAME.THREE.MathUtils.degToRad(graus);
  }

  /* =========================================================
     9. CONTROLES CONFORME O DISPOSITIVO
     ========================================================= */
  const ehMobile = AFRAME.utils.device.isMobile();

  /* Alguns aparelhos com tela sensível ao toque não são
     reconhecidos como celular (tablets, notebooks híbridos).
     Checar o toque diretamente pega todos eles. */
  const temToque = ehMobile
                   || 'ontouchstart' in window
                   || navigator.maxTouchPoints > 0;

  const controleAndar = document.querySelector('#controleAndar');

  /* O cenário só existe depois de montado, então é agora que o
     controle de andar fica sabendo até onde pode ir. Sem isso,
     atravessaria a parede.

     Este arquivo roda antes de o A-Frame terminar de montar a
     cena, então o componente pode ainda não existir. Quando for
     o caso, esperamos o evento "loaded" da entidade. */
  function avisarOsLimites() {
    const componente = rig && rig.components['andar-toque'];
    if (componente) {
      componente.definirLimites(limites);
    }
  }

  if (rig && rig.hasLoaded) {
    avisarOsLimites();
  } else if (rig) {
    rig.addEventListener('loaded', avisarOsLimites);
  }

  /* o controle de andar só aparece em aparelho com toque: no
     computador há teclado, e ali ele só ocuparia tela */
  if (temToque && controleAndar) {
    controleAndar.hidden = false;
  }

  /* ---------- onde o console cabe neste aparelho ----------

     O console está montado para uma tela larga. Num celular em
     pé a conta muda: o campo de visão horizontal cai para cerca
     de 42 graus (contra 106 no computador), porque a câmera do
     A-Frame mede os 80 graus na VERTICAL e o resto sai da
     proporção da tela. Metade de 42 é 21 — e o console, a 32
     graus à esquerda, ficaria inteiramente fora da tela.

     Daí dois arranjos.

     LATERAL (computador e óculos): painel à esquerda, com os
     quatro botões embaixo dele. Sobra tela de lado.

     CELULAR: tudo centraliza e encolhe, aproveitando a altura
     que a tela em pé tem de sobra. O painel sobe, os botões
     ficam menores e mais juntos, e os três pares cabem acima
     dos 40 graus que a metade do campo vertical permite.

     É o mesmo console nos dois casos, com as mesmas medidas em
     metros recalculadas — e não duas interfaces diferentes. A
     pessoa que testar no computador e depois no óculos encontra
     a mesma coisa nos dois. */

  const botoes3d = [btn3dProximo, btn3dSom, btn3dAjuda,
                    btn3dAnsiedade, btn3dReiniciar, btn3dSair];

  /* ONDE FICA O CONSOLE

     Não mais ao lado nem na frente: no alto do campo de visão,
     descendo quando a pessoa olha para cima (console-flutuante,
     em console.js). Os arranjos abaixo decidem só o que há DENTRO
     do console: o tamanho do painel e a grade dos botões, e
     informam ao console-flutuante o tamanho do conjunto. */
  function informarTamanho(topo, base, largura, escala) {
    consoleCena.setAttribute('console-flutuante', {
      topo: topo, base: base, largura: largura, escala: escala,
      /* a inclinação de repouso: reta nos óculos; na tela, a
         câmera começa inclinada para baixo */
      repouso: (MODO_VRBOX || cena.is('vr-mode')) ? 0 : INCLINACAO_GRAUS
    });
  }

  /* Os tamanhos foram aumentados na revisão do painel: painel mais
     alto, botões maiores e a letra maior em tudo (console-cena e
     painel-texto). O conjunto continua organizado em painel em
     cima e duas fileiras de três botões embaixo. */
  function layoutLateral() {
    informarTamanho(0.44, -0.50, 0.82, 1);
    painelConsole.setAttribute('console-cena', { largura: 0.80, altura: 0.68 });
    painelConsole.setAttribute('position', '0 0.10 0');

    botoes3d.forEach(function (botao) { botao.setAttribute('visible', true); });
    medirBotoes(0.262, 0.115, 0.272, 0.305, 0.130);
    painelAjuda.setAttribute('painel-texto', { largura: 0.92, altura: 0.42 });
    avisoAbertura.setAttribute('painel-texto', { largura: 0.90, altura: 0.34 });
  }

  function layoutCelular() {
    informarTamanho(0.36, -0.46, 0.66, 1);
    painelConsole.setAttribute('console-cena', { largura: 0.64, altura: 0.60 });
    painelConsole.setAttribute('position', '0 0.06 0');

    botoes3d.forEach(function (botao) { botao.setAttribute('visible', true); });
    medirBotoes(0.212, 0.100, 0.220, 0.285, 0.115);

    /* 0,92 m a 1,10 m de distância dão 45 graus de largura, e a
       tela de um celular em pé só tem 42: o painel de ajuda
       encolhe junto. */
    painelAjuda.setAttribute('painel-texto', { largura: 0.78, altura: 0.46 });

    /* o aviso de abertura também: a 1,15 m, 0,90 m de largura
       dão exatamente os 42 graus da tela, e o título cortava na
       beirada */
    avisoAbertura.setAttribute('painel-texto', { largura: 0.74, altura: 0.42 });
  }

  /* VR BOX: o arranjo de óculos, AUMENTADO.

     Dentro da caixa cada olho vê meia tela, ampliada pela lente,
     e o texto do arranjo lateral ficava com menos de 2 graus de
     altura — pouco para lentes simples, que borram as bordas.
     Tudo cresce cerca de 35%, e o console vai mais para a
     esquerda (48 graus em vez de 26) e um pouco mais para baixo
     (18 graus), para o tamanho maior não tapar a frente da cena:
     olhando reto, ele ocupa só o canto de baixo à esquerda. */
  function layoutVrbox() {
    layoutLateral();

    consoleCena.setAttribute('console-flutuante', 'escala', 1.35);

    avisoAbertura.setAttribute('aviso-flutuante', 'escala', 1.3);
    /* a ajuda do VR Box é a mais longa: o painel fica mais largo
       e mais alto, e um pouco menos ampliado, para ocupar a mesma
       área da visão com letra maior */
    painelAjuda.setAttribute('scale', '1.15 1.15 1.15');
    painelAjuda.setAttribute('painel-texto', { largura: 1.05, altura: 0.6 });
    escalaAnsiedade.setAttribute('scale', '1.25 1.25 1.25');
  }

  /* Os botões acompanham o painel: se ele muda de tamanho e
     eles não, sobram para fora das bordas.

     São DUAS fileiras de TRÊS, e não três de dois. A troca foi
     feita para o texto poder crescer: altura é o recurso escasso
     aqui, porque o console já ocupa de 14 a 35 graus abaixo da
     linha dos olhos e o campo vertical acaba nos 40. Largura,
     ao lado, ainda sobrava. */
  function medirBotoes(largura, altura, coluna, primeiraLinha, espacamento) {
    [[btn3dProximo, -coluna, -primeiraLinha],
     [btn3dSom, 0, -primeiraLinha],
     [btn3dAjuda, coluna, -primeiraLinha],
     [btn3dAnsiedade, -coluna, -primeiraLinha - espacamento],
     [btn3dReiniciar, 0, -primeiraLinha - espacamento],
     [btn3dSair, coluna, -primeiraLinha - espacamento]
    ].forEach(function (item) {
      item[0].setAttribute('position', `${item[1]} ${item[2]} 0`);
      item[0].setAttribute('painel-texto', { largura: largura, altura: altura });
    });
  }

  /* O arranjo de celular vale enquanto a pessoa está olhando
     para a tela. Dentro do óculos ela deixa de ver o HTML, e aí
     o arranjo lateral volta — com os botões 3D, que passam a
     ser os únicos que existem. */
  function escolherLayout() {
    /* trocar de arranjo com um painel aberto o deixaria flutuando
       fora de lugar */
    mostrarEscala(false);
    mostrarAjuda(false);

    /* No VR Box a tela está dividida em duas e a pessoa gira a
       cabeça como num óculos: vale o arranjo de óculos. */
    if (MODO_VRBOX) {
      layoutVrbox();
    } else if (temToque && !cena.is('vr-mode')) {
      layoutCelular();
    } else {
      layoutLateral();
    }
  }

  escolherLayout();

  const comoAndar = temToque
    ? 'Arraste o dedo no círculo "andar", no canto da tela, para caminhar '
      + 'pelo ambiente. '
    : 'Use as teclas W, A, S e D para andar pelo ambiente. ';

  let textoAjuda;

  /* Montada de novo a cada nível: só o Nível 5 explica como
     tocar um animal. */
  function montarTextoDaAjuda() {
    /* no Nível 5, como tocar; nos outros, nada a acrescentar */
    const comoProcurar = nivel.interacao
      ? 'Para tocar um animal, chegue a menos de 1 metro dele e selecione-o. '
      : '';

    if (MODO_VRBOX) {
      /* curto de propósito: dentro da caixa, ler cansa */
      textoAjuda =
        'Vire a cabeça para olhar. Para andar, use o joystick ou marche no '
        + 'lugar. Para selecionar, ponha '
        + 'o círculo sobre o objeto e aperte um botão (sem controle, segure '
        + 'o olhar). Segure um botão 2 s para trazer a frente para onde você '
        + 'olha. '
        + comoProcurar
        + '"Sair" encerra a qualquer momento. Com fone de ouvido, o som '
      + 'de cada animal vem da direção em que ele está.';
    } else if (ehMobile) {
      textoAjuda =
        'Gire o aparelho para olhar em volta. ' + comoAndar
        + 'Mire e segure o olhar por um instante para selecionar. '
        + comoProcurar
        + 'Use "Sair" para voltar à escolha de estímulo a qualquer momento.';
    } else {
      textoAjuda =
        'Arraste o mouse para olhar em volta. ' + comoAndar
        + 'Clique para selecionar. ' + comoProcurar
        + 'Use "Sair" para voltar à escolha de estímulo a qualquer momento.';
    }

    painelAjuda.setAttribute('painel-texto', {
      titulo: 'Como usar',
      texto: textoAjuda + '  Este é um protótipo acadêmico· não é tratamento '
             + 'nem diagnóstico.'
    });
  }

  montarTextoDaAjuda();

  if (!MODO_VRBOX && ehMobile) {
    mira.setAttribute('fuse', true);
  }

  /* =========================================================
     10. TEMPO DO NÍVEL
     Contado pelo componente "cronometro" (console.js), no mesmo
     laço que desenha a cena: começa quando o nível começa
     (ligarMedidor), zera a cada nível e para nas pausas.
     ========================================================= */
  let segundos = 0;

  function doisDigitos(n) {
    return String(n).padStart(2, '0');
  }

  rig.setAttribute('cronometro', '');
  rig.addEventListener('cronometro', function (evento) {
    segundos = evento.detail.segundos;
    tempoTexto = doisDigitos(Math.floor(segundos / 60)) + ':' + doisDigitos(segundos % 60);
    atualizarConsole();
  });

  function oCronometro() {
    return rig.components && rig.components.cronometro;
  }

  /* =========================================================
     11. ESCALA DE DESCONFORTO (autorrelato de 0 a 10)

     Nenhum sensor mede desconforto. Quem informa é a própria
     pessoa — é assim que a pesquisa de exposição trabalha, e é
     o único dado honesto que este sistema tem sobre como alguém
     está se sentindo.

     Os onze botões vêm em DUAS fileiras. Numa fileira só, onze
     botões de 9,5 cm dariam mais de um metro de largura, o que
     não cabe no campo de visão de um celular em pé.
     ========================================================= */
  const LARGURA_NOTA = 0.095;
  const ALTURA_NOTA = 0.08;
  const FOLGA_NOTA = 0.012;

  let desconfortoEscolhido = null;
  const notas = [];

  function posicionarNota(valor) {
    /* primeira fileira 0 a 5, segunda 6 a 10 */
    const fileira = valor <= 5 ? 0 : 1;
    const indice = valor <= 5 ? valor : valor - 6;
    const quantos = fileira === 0 ? 6 : 5;

    const passo = LARGURA_NOTA + FOLGA_NOTA;
    const larguraFileira = quantos * passo - FOLGA_NOTA;
    const x = -larguraFileira / 2 + LARGURA_NOTA / 2 + indice * passo;
    const y = -fileira * (ALTURA_NOTA + FOLGA_NOTA);

    return { x: x, y: y };
  }

  for (let valor = 0; valor <= 10; valor++) {
    const nota = document.createElement('a-entity');
    const onde = posicionarNota(valor);

    nota.classList.add('notaEscala', 'interface');
    nota.setAttribute('position', `${onde.x} ${onde.y} 0`);
    nota.setAttribute('painel-texto', {
      largura: LARGURA_NOTA,
      altura: ALTURA_NOTA,
      centralizar: true,
      texto: String(valor)
    });

    nota.addEventListener('click', function () {
      registrarDesconforto(valor);
    });

    /* destaque ao apontar, mas sem apagar a marcação de quem já
       foi escolhido — por isso a checagem */
    nota.addEventListener('mouseenter', function () {
      if (desconfortoEscolhido !== valor) {
        nota.setAttribute('painel-texto', 'destacado', true);
      }
    });
    nota.addEventListener('mouseleave', function () {
      if (desconfortoEscolhido !== valor) {
        nota.setAttribute('painel-texto', 'destacado', false);
      }
    });

    notas.push(nota);
    botoesEscala.appendChild(nota);
  }

  function registrarDesconforto(valor) {
    desconfortoEscolhido = valor;
    desconfortoTexto = valor + '/10';

    notas.forEach(function (nota, i) {
      nota.setAttribute('painel-texto', 'destacado', i === valor);
    });

    atualizarConsole();
    mostrarEscala(false);

    /* Guarda cada relato, e não apenas o último: a pessoa pode
       relatar mais de uma vez no mesmo nível, e a sequência diz
       mais do que o valor final — um 8 que vira 4 ao longo do
       nível é um dado, e a média dos dois esconderia. */
    marcar('desconforto-relatado', { valor: valor });
    /* conta também para as reações em andamento ou recentes */
    const medidorAgora = oMedidor();
    if (medidorAgora) {
      medidorAgora.registrarDesconforto(valor);
    }
    if (primeiroDesconforto === null) {
      primeiroDesconforto = valor;
    }
    ultimoDesconforto = valor;
    maiorDesconforto = maiorDesconforto === null ? valor : Math.max(maiorDesconforto, valor);
    relatosDeDesconforto = relatosDeDesconforto + 1;

    console.log(
      `Autorrelato — nível ${nivel.numero}, ${animal.nome}, ` +
      `${segundos}s: ${valor}/10`
    );
  }

  /* A ajuda e a escala abrem à FRENTE de quem olha, e o console
     fica à esquerda. Em tela larga os dois se cruzam no caminho,
     e um painel atravessando o outro é pior do que qualquer um
     dos dois sozinho.

     Por isso o console sai de cena enquanto há painel aberto.
     Além de resolver a sobreposição em qualquer campo de visão,
     tem sentido próprio: quem parou para ler a ajuda ou para
     dizer como se sente não está consultando o nível. */
  /* ---------- quem o apontador enxerga, agora ----------

     A classe .interface diz o que é interface, e nunca muda. A
     classe .alvo diz o que pode ser clicado NESTE momento, e é
     ela que o apontador procura.

     As duas precisam ser separadas porque o A-Frame não ignora
     objeto invisível ao calcular o raio. O painel de ajuda,
     escondido mas ainda no mesmo lugar, ficava na frente dos
     botões e engolia o clique deles: o raio parava nele, que é o
     mais próximo, e o botão atrás nunca era avisado.

     Trocar de classe não basta: o raycaster guarda a lista de
     objetos e só a refaz quando mandam. Daí o refrescar logo
     abaixo. */
  function marcarAlvos(raiz, ativo) {
    const alvos = raiz.classList.contains('interface')
      ? [raiz]
      : Array.prototype.slice.call(raiz.querySelectorAll('.interface'));

    alvos.forEach(function (el) {
      el.classList.toggle('alvo', ativo);
    });

    refrescarApontadores();
  }

  function refrescarApontadores() {
    [ponteiro, maoEsquerda, maoDireita, mira].forEach(function (el) {
      const raycaster = el && el.components && el.components.raycaster;
      if (raycaster) {
        raycaster.refreshObjects();
      }
    });
  }

  /* A escala e a ajuda abrem onde o console fica quando aberto:
     à frente de quem olha, e não num ponto fixo da sala */
  function colocarNaFrente(painel, distancia) {
    const flutuante = consoleCena.components['console-flutuante'];
    if (flutuante) {
      flutuante.colocarNaFrente(painel, distancia);
    }
  }

  function mostrarEscala(mostrar) {
    if (mostrar) {
      colocarNaFrente(escalaAnsiedade, 1.1);
    }
    escalaAnsiedade.setAttribute('visible', mostrar);
    marcarAlvos(escalaAnsiedade, mostrar);
    btn3dAnsiedade.setAttribute('painel-texto', 'texto',
      mostrar ? 'Fechar' : 'Como me sinto');
    ajustarConsoleAosPaineis();
  }

  function mostrarAjuda(mostrar) {
    if (mostrar) {
      colocarNaFrente(painelAjuda, 1.15);
    }
    painelAjuda.setAttribute('visible', mostrar);
    marcarAlvos(painelAjuda, mostrar);
    btn3dAjuda.setAttribute('painel-texto', 'texto',
      mostrar ? 'Fechar ajuda' : 'Ajuda');
    ajustarConsoleAosPaineis();
  }

  function ajustarConsoleAosPaineis() {
    const algumAberto = painelAjuda.getAttribute('visible') === true
                     || escalaAnsiedade.getAttribute('visible') === true;
    consoleCena.setAttribute('visible', !algumAberto);
    marcarAlvos(consoleCena, !algumAberto);
  }

  /* A mensagem do nível não entra nesta regra: ela fica no alto
     da visão o tempo todo (aviso-flutuante, em console.js), sem
     ocupar o lugar do console. */
  ajustarConsoleAosPaineis();

  /* Um de cada vez: dois painéis abertos no mesmo lugar ficariam
     um dentro do outro. */
  btn3dAnsiedade.addEventListener('click', function () {
    const abrindo = escalaAnsiedade.getAttribute('visible') === false;
    mostrarAjuda(false);
    mostrarEscala(abrindo);
  });

  btn3dAjuda.addEventListener('click', function () {
    const abrindo = painelAjuda.getAttribute('visible') === false;
    mostrarEscala(false);
    mostrarAjuda(abrindo);
  });

  /* As notas só existem agora, então é agora que dá para acertar
     quem é alvo: console sim, painéis fechados não. */
  mostrarEscala(false);
  mostrarAjuda(false);

  /* Com o console escondido, o botão que abriu some junto — então
     cada painel precisa fechar por si. A ajuda fecha ao ser
     tocada; a escala, ao receber uma nota ou ao tocar no título,
     que é a saída de quem abriu sem querer. */
  painelAjuda.addEventListener('click', function () {
    mostrarAjuda(false);
  });

  tituloEscala.addEventListener('click', function () {
    mostrarEscala(false);
  });

  /* =========================================================
     12. BOTÕES DE AÇÃO
     ========================================================= */

  /* ---------- Som ----------

     Navegadores PROIBEM tocar áudio antes de a pessoa interagir
     com a página. É uma proteção contra sites que tocam som
     sozinhos. Como quem chega aqui veio de outra página, o
     clique anterior não conta: precisa de um novo.

     Por isso o som começa desligado e este botão é a permissão.
     Ele não é um capricho de interface — é a única forma de o
     áudio funcionar. */
  /* A escolha fica guardada na aba do navegador. Sem isso, trocar
     de nível abriria uma página nova com o som desligado, e a
     pessoa teria que reativar a cada nível.

     Usamos sessionStorage, e não localStorage, de propósito: a
     preferência dura enquanto a aba estiver aberta e some ao
     fechar. Cada sessão de uso começa do zero. */
  const CHAVE_SOM = 'vr-exposicao:som';

  function lerPreferencia() {
    try {
      return sessionStorage.getItem(CHAVE_SOM) === 'ligado';
    } catch (erro) {
      return false;   // navegação anônima pode bloquear o acesso
    }
  }

  function guardarPreferencia(ligado) {
    try {
      sessionStorage.setItem(CHAVE_SOM, ligado ? 'ligado' : 'desligado');
    } catch (erro) {
      // sem espaço ou sem permissão: seguimos sem guardar
    }
  }

  let somLigado = lerPreferencia();

  /* O motor de áudio do navegador começa suspenso e precisa ser
     retomado a partir de um gesto da pessoa. */
  function retomarAudio() {
    const contexto = AFRAME.THREE.AudioContext.getContext();
    if (contexto && contexto.state === 'suspended') {
      contexto.resume();
    }
  }

  function aplicarSom() {
    btn3dSom.setAttribute('painel-texto', 'texto',
      somLigado ? 'Som ligado' : 'Ativar som');

    /* os sons dos animais são acontecimentos (sons.js): só
       tocam se o som estiver ligado. O medidor anota quanto do
       tempo o som ficou ligado. */
    vozes.ligar(somLigado);
    vozesDoCenario.ligar(somLigado);
    const medidor = oMedidor();
    if (medidor) {
      medidor.definirSom(somLigado);
    }

    [somAmbiente].forEach(function (entidade) {
      const componente = entidade.components.sound;

      /* O componente pode existir sem estar pronto: o arquivo de
         áudio ainda está baixando. Mexer nele nesse momento
         quebra a página. Quando terminar, o evento "sound-loaded"
         chama esta função de novo. */
      if (!componente || !componente.pool) {
        return;
      }

      if (somLigado) {
        componente.playSound();
      } else {
        componente.pauseSound();
      }
    });
  }

  /* Cada som avisa quando terminou de carregar. */
  [somAmbiente].forEach(function (entidade) {
    entidade.addEventListener('sound-loaded', function () {
      aplicarSom();
    });
  });

  btn3dSom.addEventListener('click', function () {
    somLigado = !somLigado;
    if (somLigado) {
      retomarAudio();
    }
    guardarPreferencia(somLigado);
    aplicarSom();
    marcar('som', { ligado: somLigado });
    console.log('Som:', somLigado ? 'ligado' : 'desligado');
  });

  /* ---------- retomar o som numa página nova ----------
     A pessoa já tinha ligado o som no nível anterior, mas esta é
     outra página: o navegador exige um gesto NOVO. Tentamos
     retomar de imediato e, se ainda estiver bloqueado, esperamos
     o primeiro toque, clique ou tecla — o que vier primeiro. */
  if (somLigado) {
    retomarAudio();
    aplicarSom();

    const contexto = AFRAME.THREE.AudioContext.getContext();

    if (contexto && contexto.state === 'suspended') {
      const aoPrimeiroGesto = function () {
        contexto.resume();
        aplicarSom();
        ['click', 'keydown', 'touchstart'].forEach(function (evento) {
          window.removeEventListener(evento, aoPrimeiroGesto);
        });
      };

      ['click', 'keydown', 'touchstart'].forEach(function (evento) {
        window.addEventListener(evento, aoPrimeiroGesto);
      });
    }
  } else {
    aplicarSom();
  }

  /* ---------- Reiniciar nível ----------
     Na mesma página, como a troca de nível: recarregar tiraria a
     pessoa do modo VR (e, no VR Box, repetiria a preparação). */
  btn3dReiniciar.addEventListener('click', function () {
    trocarNivel(nivel.numero, 'reiniciou');
  });

  /* ---------- Próximo nível ---------- */

  /* Um ouvinte só, que fecha a sessão E navega.

     Antes eram dois, em partes diferentes do arquivo: um
     navegava e o outro fechava. O resultado foi que, no último
     nível, o que fechava nem rodava — ele só agia quando havia
     próximo nível — e concluir o percurso ficava gravado como
     desistência. Responsabilidade partida em dois lugares
     esquece metade. */
  btn3dProximo.addEventListener('click', function () {
    /* avançar e concluir são as duas formas de TERMINAR o nível;
       nas duas, concluida = verdadeiro */
    if (buscarNivel(nivel.numero + 1)) {
      /* sem recarregar a página: o modo VR (WebXR ou VR Box) e o
         som continuam como estão */
      trocarNivel(nivel.numero + 1, 'proximo');
      return;
    }

    fecharSessao('proximo');

    /* Último nível: não há próximo, então o botão encerra o
       percurso e leva ao questionário. Sem isso, quem chegasse
       até o fim ficaria sem saída a não ser o botão "Sair" — que
       registra desistência, e terminar não é desistir. */
    window.location.href = enderecoDeSaida('concluiu');
  });

  /* Para onde "Sair" leva depende de haver participante.

     Com cadastro, leva ao questionário final — e leva de
     QUALQUER nível, não só do último. Quem tem medo alto talvez
     pare no nível 3, e essa é justamente a pessoa mais
     informativa da amostra; se só respondesse quem termina, a
     amostra se inclinaria para quem tem menos medo.

     Sem cadastro, volta para a seleção. É o caso de quem está
     testando ajustes, que não deve ser obrigado a responder um
     questionário a cada saída. */
  function enderecoDeSaida(motivo) {
    if (!Armazenamento.participante()) {
      return 'selecao.html';
    }
    return `final.html?animal=${animal.id}&nivel=${nivel.numero}&motivo=${motivo}`;
  }

  btn3dSair.addEventListener('click', function () {
    fecharSessao('sair');
    window.location.href = enderecoDeSaida('saiu');
  });

  /* =========================================================
     13. REALIDADE VIRTUAL (WebXR)

     Três coisas mudam quando a pessoa entra no óculos:

     1. O HUD em HTML desaparece. Dentro do modo VR o navegador
        mostra apenas a cena 3D, então a informação essencial
        precisa virar objeto da cena.

     2. Não há teclado. O deslocamento por W A S D não funciona;
        quem usa se move andando de verdade no espaço físico.

     3. A seleção passa a ser pelo raio do controle de mão, ou
        pelo olhar demorado quando não há controle.
     ========================================================= */

  /* ---------- o que o console mostra ----------

     O console é a mesma informação do HUD, só que como objeto
     da cena: aparece no computador, no celular e dentro do
     óculos, sem tapar o cenário. */
  function atualizarConsole() {
    painelConsole.setAttribute('console-cena', {
      animal: animal.nome,
      fobia: animal.fobia,
      nivel: nivel.numero,
      total: NIVEIS.length,
      nivelNome: nivel.nome,
      instrucao: nivel.instrucao,
      tempo: tempoTexto,
      desconforto: desconfortoTexto,
      /* calculado do nível ATUAL, a cada atualização */
      proximo: buscarNivel(nivel.numero + 1) ? 'Nível ' + (nivel.numero + 1) : 'último',
      versao: typeof VERSAO_DO_SISTEMA === 'string' ? VERSAO_DO_SISTEMA : ''
    });
  }

  atualizarConsole();

  function textoDoAviso() {
    return nivel.instrucao;
  }

  /* ONDE FICA O AVISO

     No centro da visão ele tapava justamente o que a pessoa veio
     ver (apontado na revisão da experiência). Agora ele fica no
     ALTO do campo de visão, como uma faixa, levemente inclinado
     para quem olha: dá para ler sem que ele fique na frente dos
     animais, que estão no chão, nas paredes baixas e nos móveis.

     Na tela a câmera começa inclinada 28 graus para baixo, e o
     alto da visão fica mais perto da linha dos olhos; nos óculos
     (WebXR e VR Box) a cabeça está reta, e a faixa sobe mais. */
  function posicionarAvisoNoAlto() {
    const noOculos = MODO_VRBOX || cena.is('vr-mode');
    /* graus acima do horizonte. Na tela, a câmera começa inclinada
       28 graus para baixo e o campo vertical tem 80: o alto da
       visão fica a uns 12 graus acima do horizonte */
    avisoAbertura.setAttribute('aviso-flutuante', 'alto', noOculos ? 24 : 4);
  }

  posicionarAvisoNoAlto();

  /* Um aviso curto, no mesmo painel do aviso de abertura (por
     exemplo: "chegue mais perto para tocar"). Some sozinho. */
  /* A mensagem do nível mora no console, que fica no alto: um
     nível novo o faz pulsar, para ser notado, sem descer sozinho */
  function mostrarMensagemDoNivel() {
    atualizarConsole();
    const flutuante = consoleCena.components['console-flutuante'];
    if (flutuante) {
      flutuante.pulsar();
    }
  }

  /* Um aviso curto, em resposta a uma ação da pessoa (por exemplo:
     "chegue mais perto para tocar"): desce por 3 s e volta. */
  function avisarRapido(texto) {
    const aviso = avisoAbertura.components['aviso-flutuante'];
    if (aviso) {
      aviso.mostrarTemporaria(texto, 3000);
    }
  }

  /* cada mensagem lida (apontada) vira um evento da sessão */
  avisoAbertura.addEventListener('aviso-lido', function (evento) {
    marcar('aviso-lido', { titulo: evento.detail.titulo });
  });

  function tituloDoAviso() {
    return `Nível ${nivel.numero} de ${NIVEIS.length}: ${nivel.nome}`;
  }

  /* o painel de avisos começa vazio (e invisível): ele só aparece
     para os avisos curtos e para a preparação do VR Box */
  avisoAbertura.setAttribute('painel-texto', { titulo: '', texto: '', destacado: true });

  /* o botão diz para qual nível leva, calculado do nível ATUAL */
  function rotularBotaoProximo() {
    btn3dProximo.setAttribute('painel-texto', 'texto',
      buscarNivel(nivel.numero + 1)
        ? 'Ir ao Nível ' + (nivel.numero + 1)
        : (Armazenamento.participante() ? 'Concluir' : 'Último nível'));
  }

  rotularBotaoProximo();

  /* ---------- destaque ao apontar ----------
     Sem isso, nada avisa que o retângulo é clicável. Vale para
     o raio do controle de VR, para a mira do celular e para o
     mouse: os três emitem os mesmos eventos. */
  botoes3d.forEach(function (botao) {
    botao.addEventListener('mouseenter', function () {
      botao.setAttribute('painel-texto', 'destacado', true);
    });
    botao.addEventListener('mouseleave', function () {
      botao.setAttribute('painel-texto', 'destacado', false);
    });
  });

  /* ---------- o que cada botão faz ----------
     Reaproveitamos os botões do HUD em HTML: um clique no
     objeto 3D dispara o mesmo código que já existe, em vez de
     duplicar a lógica em dois lugares. */
  /* ---------- traduzir o que o A-Frame escreve em inglês ----------

     O botão de VR e o de sair do VR são criados pelo próprio
     A-Frame, já com texto em inglês, e não têm como ser
     configurados. Traduzimos depois que ele os coloca na página.

     A mensagem de permissão dos sensores, essa sim, é
     configurável: está em experiencia.html, no <a-scene>. */
  function traduzirBotoesDoAFrame() {
    const vr = document.querySelector('.a-enter-vr-button');
    const ar = document.querySelector('.a-enter-ar-button');
    const sair = document.querySelector('.a-modal button');

    if (vr) {
      vr.setAttribute('title',
        'Entrar no modo de Realidade Virtual, com óculos ou em tela cheia');
    }
    if (ar) {
      ar.setAttribute('title', 'Entrar no modo de Realidade Aumentada');
    }
    if (sair && sair.textContent.trim() === 'Exit VR') {
      sair.textContent = 'Sair da Realidade Virtual';
    }
  }

  /* ---------- avisar se este navegador suporta VR ----------

     A informação entra no painel de ajuda, e não numa barra
     própria. Ela interessa sobretudo a quem está montando a
     sessão de testes: saber, antes de entregar o óculos, se
     aquele aparelho aceita Realidade Virtual. */
  function anunciarSuporteVR(aviso) {
    painelAjuda.setAttribute('painel-texto', 'texto',
      textoAjuda
      + '  Este é um protótipo acadêmico· não é tratamento nem '
      + 'diagnóstico.  ' + aviso);
  }

  function verificarSuporteVR() {
    if (!navigator.xr) {
      anunciarSuporteVR('Realidade Virtual não disponível neste navegador.');
      return;
    }

    navigator.xr.isSessionSupported('immersive-vr').then(function (suportado) {
      anunciarSuporteVR(suportado
        ? 'Realidade Virtual disponível· use o botão no canto da tela.'
        : 'Realidade Virtual não disponível neste aparelho.');
    }).catch(function () {
      anunciarSuporteVR('Realidade Virtual não disponível neste aparelho.');
    });
  }

  if (!MODO_VRBOX) {
    verificarSuporteVR();
  }
  traduzirBotoesDoAFrame();

  /* ---------- entrar e sair do modo VR ---------- */
  cena.addEventListener('enter-vr', function () {
    /* O console não precisa ser ligado aqui: ele já é um objeto
       da cena e está visível o tempo todo, no computador, no
       celular e dentro do óculos. Antes, era só aqui que a
       interface aparecia em 3D. */

    /* Dentro do óculos o HTML deixa de existir, então o arranjo
       lateral volta — com os botões 3D, que passam a ser os
       únicos botões da experiência. */
    escolherLayout();
    posicionarAvisoNoAlto();

    /* No óculos não há mouse nem toque de tela: o ponteiro da
       interface fica sem serventia, e a mira precisa enxergar
       também os botões. Fora do óculos ela volta a enxergar só
       os animais — é o que impede a seleção por olhar de acionar
       um botão sozinha. */
    mira.setAttribute('raycaster', 'objects', '.clicavel, .clicavel *, .alvo');

    /* Entrar em VR exigiu um clique, então o áudio pode voltar. */
    if (somLigado) {
      retomarAudio();
    }

    /* Sem controle de mão, a seleção é pelo olhar demorado.
       Se um controle aparecer, desligamos isso para a pessoa
       não acionar coisas sem querer só de olhar. */
    mira.setAttribute('fuse', true);

    console.log('Entrou no modo VR.');
  });

  cena.addEventListener('exit-vr', function () {
    escolherLayout();
    posicionarAvisoNoAlto();
    mira.setAttribute('raycaster', 'objects', '.clicavel, .clicavel *, .aviso-alvo');
    mira.setAttribute('fuse', ehMobile);
    console.log('Saiu do modo VR.');
  });

  /* ---------- joystick dos controles de mão (Quest e afins) ----------
     O mesmo caminho do círculo "andar": anda na direção do
     olhar e para nas paredes. Velocidade reduzida (70%) pelo
     mesmo motivo do VR Box: dentro do óculos, rápido enjoa. */
  [maoEsquerda, maoDireita].forEach(function (mao) {
    if (!mao) {
      return;
    }
    mao.addEventListener('thumbstickmoved', function (evento) {
      const andar = rig.components['andar-toque'];
      if (!andar || !andar.direcao || andar.ativo) {
        return;
      }
      const x = Math.abs(evento.detail.x) > 0.2 ? evento.detail.x : 0;
      const y = Math.abs(evento.detail.y) > 0.2 ? evento.detail.y : 0;
      andar.direcao.x = x * 0.7;
      andar.direcao.y = y * 0.7;
    });
  });

  cena.addEventListener('controllerconnected', function (evento) {
    mira.setAttribute('fuse', false);
    console.log('Controle conectado:', evento.detail.name);
  });

  /* =========================================================
     14. REGISTROS DE CARREGAMENTO
     ========================================================= */
  /* =========================================================
     14b. PREPARAÇÃO NO VR BOX

     No primeiro nível, a pessoa ainda está pondo o celular na
     caixa e a caixa no rosto. O aviso central vira um quadro de
     "pronto?". Quando ela aperta um botão — ou segura o olhar
     nele —, três coisas acontecem juntas:

     1. a frente da cena passa a ser para onde ela está olhando;
     2. as medidas começam;
     3. o aviso mostra o nível e a instrução, como de costume.
     ========================================================= */
  let preparacaoAtiva = false;
  let quadroDoAviso = null;
  let giroDoAviso = 0;

  /* O quadro NÃO gruda no olhar. Grudado, ele ficaria sempre no
     centro da visão — e a seleção pelo olhar o acionaria sozinha
     em segundo e meio, com o celular ainda na mão. Foi o que o
     teste mostrou na primeira versão.

     Ele fica parado e só muda de lugar se a pessoa estiver
     virada para longe dele (mais de 50 graus): aí reaparece à
     frente dela. Assim ninguém fica procurando o quadro, e
     olhar para ele continua sendo uma escolha. */
  function posicionarAviso(giro) {
    const distanciaAviso = 1.15;
    giroDoAviso = giro;
    avisoAbertura.object3D.position.set(
      -Math.sin(giro) * distanciaAviso, 1.6, -Math.cos(giro) * distanciaAviso);
    avisoAbertura.object3D.rotation.set(0, giro, 0);
  }

  function acompanharOlhar() {
    if (!preparacaoAtiva) {
      return;
    }
    const giro = camera.object3D.rotation.y;
    let diferenca = giro - giroDoAviso;
    diferenca = Math.atan2(Math.sin(diferenca), Math.cos(diferenca));
    if (Math.abs(diferenca) > AFRAME.THREE.MathUtils.degToRad(50)) {
      posicionarAviso(giro);
    }
    quadroDoAviso = requestAnimationFrame(acompanharOlhar);
  }

  let relogioDoSinal = null;

  /* O quadro mostra, ao vivo, o que chega do controle. É a forma
     de saber, já de óculos, se o problema é o controle não
     chegar ou outra coisa. */
  function textoDaPreparacao() {
    const modo = cena.components['modo-vrbox'];
    const sinal = modo ? modo.descreverSinal() : '';
    return 'Já de óculos, aperte qualquer botão. Sem controle, olhe para '
         + 'este quadro até o círculo fechar.  Controle: ' + sinal;
  }

  /* O SOM NO VR BOX

     O navegador só deixa tocar som depois de um gesto da pessoa
     NESTA página, e dentro da caixa não há como tocar na tela. Por
     isso, ainda com o celular na mão, uma capa pede um toque: ele
     liga o som, que fica ligado em todos os níveis (a troca de
     nível acontece na mesma página). A capa é desenhada duas vezes,
     uma em cada metade da tela, como a cena. Quem já pôs o celular
     na caixa pode seguir com um botão do controle, sem som; o
     botão "Ativar som" continua no console. */
  function pedirToqueParaOSom() {
    if (somLigado && AFRAME.THREE.AudioContext.getContext().state === 'running') {
      return;
    }
    const capa = document.createElement('div');
    capa.className = 'capa-som';
    const texto = '<p><strong>Toque na tela</strong> para ligar o som e começar.</p>'
      + '<p>Se puder, use <strong>fone de ouvido</strong>: o som de cada animal vem '
      + 'da direção em que ele está.</p>';
    capa.innerHTML = '<div class="capa-som__metade">' + texto + '</div>'
                   + '<div class="capa-som__metade">' + texto + '</div>';
    document.body.appendChild(capa);

    let fechada = false;
    function fechar(comSom) {
      if (fechada) {
        return;
      }
      fechada = true;
      if (capa.parentNode) {
        capa.parentNode.removeChild(capa);
      }
      cena.removeEventListener('vrbox-botao', semSom);
      if (comSom) {
        retomarAudio();
        somLigado = true;
        guardarPreferencia(true);
        aplicarSom();
        marcar('som', { ligado: true, como: 'toque-inicial' });
      }
    }
    function semSom() { fechar(false); }
    capa.addEventListener('click', function () { fechar(true); });
    capa.addEventListener('touchend', function (evento) {
      evento.preventDefault();
      fechar(true);
    });
    cena.addEventListener('vrbox-botao', semSom);
  }

  function comecarPreparacaoVrbox() {
    preparacaoAtiva = true;
    pedirToqueParaOSom();

    /* o quadro fica na altura dos olhos e um pouco mais alto,
       para caber a linha do controle */
    avisoAbertura.setAttribute('painel-texto', {
      titulo: 'Coloque o óculos',
      texto: textoDaPreparacao(),
      altura: 0.46,
      destacado: true
    });
    relogioDoSinal = setInterval(function () {
      avisoAbertura.setAttribute('painel-texto', 'texto', textoDaPreparacao());
    }, 500);

    /* Qualquer botão dá a partida, esteja a mira onde estiver.
       A primeira versão exigia o círculo sobre o quadro, e um
       olhar um pouco acima já fazia o botão não fazer nada. */
    cena.addEventListener('vrbox-botao', terminarPreparacaoVrbox);

    /* enquanto a pessoa se prepara, quem posiciona o quadro é
       esta página, e não o aviso-flutuante */
    const aviso = avisoAbertura.components['aviso-flutuante'];
    if (aviso) {
      aviso.fixar(true);
    }

    /* e passa a ser clicável pela mira. Sem controle, o olhar
       precisa ficar nele um pouco mais que o normal: 2,5 s. */
    avisoAbertura.classList.add('interface', 'alvo');
    refrescarApontadores();
    mira.setAttribute('cursor', 'fuseTimeout', 2500);
    posicionarAviso(camera.object3D.rotation.y);

    avisoAbertura.addEventListener('click', terminarPreparacaoVrbox);
    acompanharOlhar();
  }

  function terminarPreparacaoVrbox() {
    if (!preparacaoAtiva) {
      return;
    }
    preparacaoAtiva = false;
    cancelAnimationFrame(quadroDoAviso);
    clearInterval(relogioDoSinal);
    avisoAbertura.removeEventListener('click', terminarPreparacaoVrbox);
    cena.removeEventListener('vrbox-botao', terminarPreparacaoVrbox);

    const modo = cena.components['modo-vrbox'];
    if (modo) {
      modo.recentralizar();
    }

    avisoAbertura.classList.remove('interface', 'alvo');
    refrescarApontadores();
    mira.setAttribute('cursor', 'fuseTimeout', 1500);

    /* o quadro volta a ser a mensagem do nível, no alto */
    avisoAbertura.setAttribute('painel-texto', 'altura', 0.34);
    posicionarAvisoNoAlto();
    const aviso = avisoAbertura.components['aviso-flutuante'];
    if (aviso) {
      aviso.fixar(false);
    }
    mostrarMensagemDoNivel();

    marcar('vrbox-pronto', {});
    ligarMedidor();
  }

  /* =========================================================
     15. MEDIR E FECHAR

     O medidor (metricas.js) recebe a câmera e TODOS os animais.
     A cada amostra ele usa só os que estão visíveis naquele
     instante: quem ainda não apareceu, ou entrou embaixo do
     sofá, não conta como estímulo presente.
     ========================================================= */
  /* O componente só existe depois de o A-Frame montar a cena, e
     este arquivo roda antes disso. Guardar a referência agora
     guardaria "undefined" para sempre. Por isso a busca acontece
     na hora de usar. */
  function oMedidor() {
    return rig && rig.components && rig.components.medidor;
  }

  /* cada janela de reação do medidor (metricas.js) vira um evento
     da sessão */
  rig.addEventListener('reacao', function (evento) {
    marcar('reacao', evento.detail);
  });

  let medindo = false;

  function ligarMedidor() {
    const medidor = oMedidor();

    /* o tempo do nível começa junto com o nível, mesmo que o
       medidor ainda não esteja pronto */
    const cronometro = oCronometro();
    if (cronometro && !medindo) {
      cronometro.zerar();
      cronometro.ligar(true);
    }

    if (medidor && copias.length && !medindo) {
      medindo = true;
      medidor.comecar(camera, copias.map(function (c) { return c.raiz; }), { distanciaNivel: distancia });
      medidor.definirSom(somLigado);
      marcar('nivel-iniciado', {
        distancia: +distancia.toFixed(2),
        quantidade: copias.length,
        ja_na_cena: posicoesPresentes.length,
        vao_aparecer: instantes.length
      });
      /* as aparições contam a partir de agora: no VR Box, os
         segundos gastos pondo o celular na caixa não entram */
      agendarAparicoes();
    }
  }

  /* cada animal que a pessoa olhou depois de ele aparecer */
  rig.addEventListener('animal-visto', function (evento) {
    const indice = copias.findIndex(function (c) { return c.raiz === evento.detail.raiz; });
    marcar('animal-visto', { indice: indice, latencia: +evento.detail.latencia.toFixed(2) });
  });

  /* ---------------------------------------------------------
     O RESUMO DO NÍVEL

     O que o medidor calculou, mais o que só esta página sabe:
     se houve toque, os relatos de desconforto, a distância do
     nível e como o nível terminou.

     encerramento:
       proximo      a pessoa avançou (ou concluiu o nível 5)
       sair         a pessoa apertou "Sair"
       interrompida a página foi para o segundo plano e não
                    voltou (o celular apagou, trocou de app)
       fechou       a página foi fechada sem botão nenhum
     --------------------------------------------------------- */
  function resumoDoNivel(encerramento) {
    const resumo = oMedidor().resumo();
    resumo.tocou = tocouNoAnimal;
    resumo.toques = toques;
    resumo.desconforto = ultimoDesconforto;
    resumo.desconforto_maximo = maiorDesconforto;
    resumo.relatos_desconforto = relatosDeDesconforto;
    resumo.distancia_nivel = +distancia.toFixed(2);
    resumo.encerramento = encerramento;
    return resumo;
  }

  /* ---------------------------------------------------------
     FECHAR A SESSÃO

     Uma vez só, aconteça o que acontecer antes: trocar de
     nível, sair, fechar a aba.

     Ir para o segundo plano NÃO fecha: o medidor pausa e grava
     um resumo PARCIAL (encerramento "interrompida"). Se a
     pessoa voltar, a medição continua e o resumo final
     substitui o parcial. Se não voltar, o parcial é o que fica.
     Antes, apagar a tela por um instante encerrava o nível como
     desistência e parava a medição para sempre.
     --------------------------------------------------------- */
  function fecharSessao(encerramento) {
    const medidor = oMedidor();

    if (sessaoFechada || !medidor || !medindo) {
      return;
    }
    sessaoFechada = true;
    /* parar fecha as janelas de reação abertas e emite as que
       esperavam um relato tardio (cada uma vira um evento) */
    medidor.parar();
    const cronometro = oCronometro();
    if (cronometro) {
      cronometro.ligar(false);
    }

    const resumo = resumoDoNivel(encerramento);
    /* o que não tem coluna na tabela "metricas" vai como evento */
    /* a variação do desconforto no nível (primeiro − último relato):
       positiva quando diminuiu. Só existe com dois relatos ou mais. */
    marcar('resumo-do-nivel', Object.assign(medidor.resumoExtra(), {
      desconforto_primeiro: primeiroDesconforto,
      desconforto_ultimo: ultimoDesconforto,
      desconforto_variacao: relatosDeDesconforto >= 2 ? primeiroDesconforto - ultimoDesconforto : null
    }));
    Armazenamento.registrarMetricas(sessao, resumo, encerramento === 'proximo');

    console.log('Sessão encerrada (' + encerramento + '):', resumo);
  }

  /* ---------------------------------------------------------
     TROCAR DE NÍVEL NA MESMA PÁGINA

     Antes, cada nível era uma página nova. Trocar de página tira
     o navegador do modo de Realidade Virtual (WebXR) e, no VR
     Box, obrigava a refazer a preparação; o som também voltava
     desligado. Agora a página é a mesma: o cenário fica, e só o
     que depende do nível é refeito.

     1. a sessão do nível que termina é fechada (métricas
        gravadas, com a forma de encerramento);
     2. os animais dele saem de cena, a agenda de aparições é
        esvaziada e as portas que se abriram voltam a fechar;
     3. a pessoa volta ao ponto de partida: os animais do nível
        novo são dispostos a partir dali, e todos os
        participantes começam cada nível do mesmo lugar;
     4. o nível novo monta os seus animais, abre uma sessão nova
        e o medidor recomeça do zero;
     5. o aviso mostra o nível e a instrução, como na abertura.

     O endereço da página é atualizado (sem recarregar), para que
     recarregar ou voltar caia no nível certo.
     --------------------------------------------------------- */
  function trocarNivel(numero, encerramento) {
    const novo = buscarNivel(numero);
    if (!novo) {
      return;
    }

    fecharSessao(encerramento);

    const agenda = rig.components.agenda;
    if (agenda) {
      agenda.limpar();
    }
    copias.forEach(function (copia) {
      /* tirar o comportamento primeiro: é ele que apaga o fio
         da aranha, que não é filho do animal */
      copia.raiz.removeAttribute('vida-animal');
      if (copia.raiz.parentNode) {
        copia.raiz.parentNode.removeChild(copia.raiz);
      }
    });
    copias.length = 0;
    document.querySelectorAll('[porta-armario]').forEach(function (porta) {
      const componente = porta.components['porta-armario'];
      if (componente) {
        componente.fechar();
      }
    });

    rig.object3D.position.set(0, 0, 0);
    if (!cena.is('vr-mode')) {
      camera.object3D.position.x = 0;
      camera.object3D.position.z = 0;
    }

    nivel = novo;
    distancia = distanciaDoNivel(animal, nivel);
    quantidade = quantidadeDoNivel(animal, nivel);
    sorteia = sorteador(nivel.numero * 7919 + animal.id.length * 131);
    ordemDasEntradas = ordenarEntradas();
    proximaEntrada = 0;
    papelDa.ordem = null;

    sessao = Armazenamento.abrirSessao(animal.id, nivel.numero, comoEstouUsando);
    inicioSessao = performance.now();
    tocouNoAnimal = false;
    toques = 0;
    primeiroDesconforto = null;
    ultimoDesconforto = null;
    maiorDesconforto = null;
    relatosDeDesconforto = 0;
    sessaoFechada = false;
    medindo = false;
    segundos = 0;
    tempoTexto = '00:00';
    desconfortoTexto = '';
    desconfortoEscolhido = null;
    notas.forEach(function (nota) {
      nota.setAttribute('painel-texto', 'destacado', false);
    });

    montarAnimais();

    mostrarEscala(false);
    mostrarAjuda(false);
    montarTextoDaAjuda();
    rotularBotaoProximo();
    atualizarConsole();
    mostrarMensagemDoNivel();

    try {
      window.history.replaceState(null, '', enderecoDoNivel(nivel.numero));
    } catch (erro) {
      /* sem histórico (arquivo aberto do disco): segue igual */
    }

    const medidor = oMedidor();
    if (medidor) {
      medidor.zerar();
    }
    ligarMedidor();
    console.log('Nível trocado na mesma página:', nivel.numero, '| distância:',
      distancia.toFixed(2), 'm');
  }

  document.addEventListener('visibilitychange', function () {
    const medidor = oMedidor();
    if (sessaoFechada || !medidor || !medindo) {
      return;
    }
    if (document.visibilityState === 'hidden') {
      medidor.pausar();
      marcar('pausa', {});
      Armazenamento.registrarMetricas(sessao, resumoDoNivel('interrompida'), false);
    } else {
      medidor.retomar();
      marcar('retomada', {});
    }
  });

  window.addEventListener('pagehide', function () {
    fecharSessao('fechou');
  });

  /* Tenta enviar assim que a cena está de pé. Falha em
     silêncio: o que não for fica na fila para a próxima. */
  if (Armazenamento.configurado() && Armazenamento.pendentes() > 0) {
    Armazenamento.sincronizar();
  }

  cena.addEventListener('loaded', function () {
    /* A regra de quem aparece é reaplicada agora: chamada antes de
       a cena carregar, a ordem de mostrar o console se perdia na
       inicialização do A-Frame, e ele ficava escondido. */
    consoleCena.setAttribute('visible', false);
    ajustarConsoleAosPaineis();

    /* Dentro da caixa, a inclinação vem do sensor: somar os -28
       graus deixaria o horizonte torto, o que enjoa. */
    inclinarCamera(MODO_VRBOX ? 0 : INCLINACAO_GRAUS);

    if (MODO_VRBOX) {
      const modo = cena.components['modo-vrbox'];
      if (modo) {
        modo.restaurarGiro();
      }
    }

    /* Na preparação, as medidas só começam quando a pessoa disser
       que está pronta: os segundos gastos colocando o celular na
       caixa não são tempo de exposição. */
    if (preparandoVrbox) {
      comecarPreparacaoVrbox();
    } else {
      ligarMedidor();
    }

    console.log('Cena 3D carregada com sucesso.');
    console.log('Versão do A-Frame:', AFRAME.version);
    console.log('Animal:', animal.nome, '| tamanho real:', animal.tamanhoReal, 'm');
    console.log('Nível:', nivel.numero, '| distância:', distancia.toFixed(2), 'm');
    console.log('Dispositivo móvel:', ehMobile);
  });

}
