/* =========================================================
   DADOS DO SISTEMA
   ---------------------------------------------------------
   Fonte única de verdade sobre os animais e os níveis.
   Carregado por selecao.html e por experiencia.html.

   Para alterar um nome, uma distância ou acrescentar um
   animal, mude AQUI — e todas as páginas acompanham.
   ========================================================= */

/* Versão do sistema, mostrada pequena no canto do painel da
   experiência. Mudar a cada publicação, junto com o "?v=" dos
   arquivos nas páginas HTML (que força o navegador a baixar a
   versão nova em vez de usar a cópia guardada). */
const VERSAO_DO_SISTEMA = '2026-12-01d';

/* ---------------------------------------------------------
   OS CINCO ESTÍMULOS

   id          → usado na URL (experiencia.html?animal=cobra)
   nome        → o que aparece na tela
   fobia       → nome técnico, para a documentação do TCC
   ambiente    → nome do cenário, exibido na tela de seleção
   cenario     → qual cenário montar em cena. Os cenários são
                 construídos por cenarios.js. Dois animais podem
                 compartilhar o mesmo cenário (a aranha e o rato
                 aparecem os dois numa sala)
   icone       → emoji exibido nos cards
   modelo      → caminho do arquivo 3D dentro de assets/models/
   sons        → o que o animal faz soar, e em que momento (ver
                 sons.js). Cada chave é um acontecimento do
                 comportamento (comportamentos.js):
                   chamado  ao parar, às vezes (guincho, coaxar)
                   corrida  ao arrancar ou correr (patas)
                   passos   ao começar a andar devagar
                   pouso    ao pousar de um pulo
                   alerta   quando a pessoa chega perto (sibilo)
                 e cada valor diz o arquivo, o volume, quanto dura
                 e o intervalo mínimo entre dois toques. A aranha
                 não tem som próprio: aranhas não fazem som audível
   tamanhoReal → tamanho do animal na cena, EM METROS. O código usa
                 este número para redimensionar qualquer modelo 3D,
                 seja qual for a escala do arquivo
   escalaVisual → quantas vezes o animal é mostrado maior que o
                 tamanho real.

                 Existe porque tamanho real e estímulo perceptível
                 são coisas diferentes. Uma barata de 5 cm a 3
                 metros ocupa 5 pixels na tela: fisicamente
                 correto e visualmente inútil. Mostrada 4,5 vezes
                 maior, ela vira um estímulo de verdade.

                 O tamanho real fica registrado acima, separado,
                 para o TCC poder declarar os dois números: o do
                 animal e o da apresentação.

   medida      → a qual dimensão do modelo o tamanhoReal se refere:
                 'maior' (o normal), 'altura', 'largura' ou
                 'profundidade'. Existe porque a pose do modelo nem
                 sempre acompanha a forma do animal: a cobra vem
                 empinada, então a maior dimensão dela é a altura
   rotacao     → giro aplicado ao modelo para ele ficar de frente
                 para quem observa. Ajuste depois de ver o modelo
   fatorQuantidade
               → ajuste fino do número de cópias deste animal, em
                 cima da quantidade que o nível pede. Vale 1 quando
                 não está escrito.

                 Existe porque "muitos" não quer dizer a mesma
                 coisa para todo bicho. Uma cozinha com vinte e
                 quatro baratas é uma cena reconhecível; uma mata
                 com quinze cobras de 1,4 m não é — vira um
                 tapete de cobras, que é exagero e ainda pesa na
                 taxa de quadros. Por isso a barata multiplica e a
                 cobra divide.

                 O Nível 1 ignora este fator: o primeiro contato é
                 sempre com UM animal, para todos.
   animacoes   → quais animações do arquivo usar em cada situação.
                 Basta um PEDAÇO do nome: o modelo pode chamar de
                 "SnakeArmature|Snake_Idle", e 'Idle' já encontra.
                 Vale null quando o modelo não traz animações —
                 nesse caso o código gera um movimento simples.

                 'ataque' é o clipe tocado no BOTE (ver
                 comportamentos.js). O bote passou a existir por
                 pedido na revisão da experiência, mas só nos
                 Níveis 4 e 5, só depois de a pessoa encarar o
                 animal por alguns segundos, e anunciado na
                 instrução do nível: é um susto previsível, que a
                 pessoa pode evitar desviando o olhar. Nos Níveis 1
                 a 3 continua não havendo ataque nenhum.
                 'voo' (barata) é o clipe da barata voando perto do
                 rosto, também só nos Níveis 4 e 5.

                 'reagindo' vale null quando o modelo não tem uma
                 animação de reação aceitável. É o caso da barata,
                 cujas únicas opções seriam atacar ou voar para
                 cima de quem observa, e da cobra, cujo arquivo traz
                 uma animação só. Nesses casos o código gera um
                 sobressalto curto, feito de um giro rápido.
   distanciaLonge → distância do nível 1, em metros
   distanciaPerto → distância do nível 5, em metros

   As distâncias variam por animal porque os tamanhos variam muito:
   a 7 metros, uma cobra de 1,2 m é visível e uma barata de 5 cm
   ocupa menos de 2 pixels na tela. O mínimo de 1,2 m existe para o
   animal continuar dentro do campo de visão de quem está em pé.
   --------------------------------------------------------- */
const ANIMAIS = [
  {
    id: 'cobra',
    nome: 'Cobra',
    fobia: 'Ofidiofobia',
    ambiente: 'Floresta',
    cenario: 'floresta',
    icone: '🐍',
    inicial: 'C',
    modelo: 'assets/models/cobra.glb',
    sons: {
      passos: { arquivo: 'assets/sounds/cobra-rastejar.wav', volume: 0.5, duracao: 1.4, intervalo: 3 },
      alerta: { arquivo: 'assets/sounds/cobra-sibilo.wav', volume: 0.9, duracao: 1.3, intervalo: 6 }
    },
    animacoes: { parado: 'Animation', movendo: 'Animation', reagindo: null, ataque: null },
    distanciaLonge: 5.5,
    distanciaPerto: 1.3,
    tamanhoReal: 1.4,
    escalaVisual: 1.0,
    medida: 'maior',
    /* o modelo vem de lado (cabeça para +X): o giro o deixa de
       frente para quem observa, como os outros */
    rotacao: '0 -90 0',
    /* o arquivo traz duas cobras; só a primeira aparece */
    umaArmacao: true,
    fatorQuantidade: 0.5
  },
  {
    id: 'rato',
    nome: 'Rato',
    fobia: 'Musofobia',
    ambiente: 'Sala',
    cenario: 'sala',
    icone: '🐀',
    inicial: 'R',
    modelo: 'assets/models/rato.glb',
    sons: {
      chamado: { arquivo: 'assets/sounds/rato-guincho.wav', volume: 0.75, duracao: 0.6, intervalo: 3 },
      corrida: { arquivo: 'assets/sounds/rato-patas.wav', volume: 0.6, duracao: 0.9, intervalo: 1.2 }
    },
    animacoes: { parado: 'Idle', movendo: 'Walk', reagindo: 'Jump', ataque: 'Attack' },
    distanciaLonge: 3.2,
    distanciaPerto: 0.9,
    tamanhoReal: 0.25,
    escalaVisual: 1.8,
    medida: 'maior',
    rotacao: '0 0 0'
  },
  {
    id: 'barata',
    nome: 'Barata',
    fobia: 'Katsaridafobia',
    ambiente: 'Cozinha',
    cenario: 'cozinha',
    icone: '🪳',
    inicial: 'B',
    modelo: 'assets/models/barata.glb',
    sons: {
      corrida: { arquivo: 'assets/sounds/barata-patas.wav', volume: 0.55, duracao: 0.6,
                 intervalo: 0.8, emissores: 3 },
      /* o zumbido das asas, quando ela voa perto do rosto */
      voo: { arquivo: 'assets/sounds/barata-voo.wav', volume: 0.9, duracao: 1.3,
             intervalo: 0, emissores: 1, refDistance: 0.5 }
    },
    animacoes: { parado: 'Idle', movendo: 'Walk', reagindo: null, ataque: 'Attack',
                 voo: 'flying' },
    distanciaLonge: 1.9,
    distanciaPerto: 0.75,
    tamanhoReal: 0.05,
    escalaVisual: 4.5,
    medida: 'maior',
    /* o modelo vem de costas para quem observa */
    rotacao: '0 180 0',
    fatorQuantidade: 1.6
  },
  {
    id: 'aranha',
    nome: 'Aranha',
    fobia: 'Aracnofobia',
    ambiente: 'Sala',
    cenario: 'sala',
    icone: '🕷️',
    inicial: 'A',
    modelo: 'assets/models/aranha.glb',
    sons: {},
    animacoes: { parado: 'Idle', movendo: 'Walk', reagindo: 'Jump', ataque: 'Attack' },
    distanciaLonge: 2.6,
    distanciaPerto: 0.85,
    tamanhoReal: 0.08,
    escalaVisual: 3.6,
    medida: 'maior',
    rotacao: '0 0 0'
  },
  {
    id: 'sapo',
    nome: 'Sapo',
    fobia: 'Ranidafobia',
    ambiente: 'Quintal',
    cenario: 'quintal',
    icone: '🐸',
    inicial: 'S',
    modelo: 'assets/models/sapo.glb',
    sons: {
      chamado: { arquivo: 'assets/sounds/sapo-coaxar.wav', volume: 0.85, duracao: 1.1, intervalo: 2.5 },
      pouso: { arquivo: 'assets/sounds/sapo-pouso.wav', volume: 0.5, duracao: 0.2, intervalo: 0.3 }
    },
    animacoes: { parado: 'Idle', movendo: 'Jump', reagindo: 'Jump', ataque: 'Attack' },
    distanciaLonge: 2.6,
    distanciaPerto: 0.85,
    tamanhoReal: 0.10,
    escalaVisual: 3.0,
    medida: 'maior',
    rotacao: '0 0 0',
    /* O corpo do modelo vem verde, da cor da grama do quintal, e o
       sapo sumia nela. O material "Green" passa a ter tons de
       sapo-cururu (marrom-ocre), um por cópia, sem o brilho
       metálico que o escurecia (ver recolorir, em experiencia.js) */
    recolorir: { material: 'Green', cores: ['#C2843F', '#B07034', '#CF9550', '#A86A33', '#BB7B3A'],
                 metalico: 0, aspereza: 0.6 },
    /* mais sapos por nível (o Nível 1 continua com um só) */
    fatorQuantidade: 1.6
  }
];

/* ---------------------------------------------------------
   OS CINCO NÍVEIS DE EXPOSIÇÃO

   Além do texto, cada nível guarda os valores que a cena 3D
   usa de verdade:

   proporcao → onde o nível fica entre o longe e o perto do animal:
               1 = na distância mais longe, 0 = na mais próxima.
               Assim a mesma progressão vale para todos os animais,
               em distâncias adequadas ao tamanho de cada um
   quantidade → quantos animais aparecem. A progressão dos níveis
                acontece em duas dimensões ao mesmo tempo: eles ficam
                mais perto E em maior número
   ritmo     → o quanto os animais se agitam: 1 é o ritmo natural
               da espécie; abaixo de 1, andam mais devagar, correm
               menos e param por mais tempo. Os animais se movem
               EM TODOS OS NÍVEIS; o ritmo é o que gradua esse
               movimento
   interacao → o usuário pode tocar o animal? (Nível 5)
   bote      → (Níveis 4 e 5) se a pessoa encarar um animal por
               "observacao" segundos, ele dá um bote na direção
               dela e volta. É anunciado na instrução do nível
   passagemRosto → (Níveis 4 e 5; barata e aranha) de tempos em
               tempos, uma barata voa ou uma aranha desce pelo fio
               e atravessa o campo de visão bem perto do rosto,
               seguindo depois o seu caminho. "primeira" é quando
               acontece a primeira (s de cena) e "intervalo", o
               intervalo sorteado entre uma e outra

   A distância do nível é a MENOR distância a que um animal chega
   da pessoa por conta própria (ver comportamentos.js). Se ela
   quiser chegar mais perto, pode — e isso é medido.
   instrucao → texto exibido no painel de instruções

   As distâncias cabem dentro do cenário fechado (um quarto de
   9 m de profundidade) e mantêm o animal no campo de visão.
   --------------------------------------------------------- */
/* aosPes (Níveis 4 e 5): de tempos em tempos, um animal no chão
   vem até os pés da pessoa, seguindo a posição real dela, e fica
   ali alguns segundos antes de ir embora.
     chegada       a que distância dos pés ele para (m, no chão)
     primeira      quando acontece a primeira vez (s de cena)
     intervalo     espera entre uma e outra (s, sorteada)
     aoMesmoTempo  quantos animais podem estar vindo/parados aos pés
   Nos Níveis 1 a 3 os animais vêm na direção da pessoa, mas param
   na distância do nível: é isso que torna a exposição gradual. */
const NIVEIS = [
  {
    numero: 1,
    nome: 'Visualização Distante',
    descricao: 'Um animal aparece ao longe e se move com calma. Você apenas observa.',
    instrucao: 'Um animal vai aparecer ao longe. Observe no seu tempo. '
             + 'Você pode sair a qualquer momento.',
    proporcao: 1.0,
    quantidade: 1,
    ritmo: 0.6,
    interacao: false
  },
  {
    numero: 2,
    nome: 'Aproximação Moderada',
    descricao: 'Os animais chegam mais perto, ainda a uma distância confortável, e se movem com calma.',
    instrucao: 'Os animais vão chegar um pouco mais perto. Respire com calma e '
             + 'avance apenas quando se sentir pronta.',
    proporcao: 0.55,
    quantidade: 3,
    ritmo: 0.75,
    interacao: false
  },
  {
    numero: 3,
    nome: 'Movimento do Estímulo',
    descricao: 'Na mesma distância do nível anterior, os animais passam a se mover no ritmo natural: correm, sobem, pulam.',
    instrucao: 'Os animais passam a se mover mais, na mesma distância. '
             + 'Continue observando no seu ritmo.',
    proporcao: 0.55,
    quantidade: 6,
    ritmo: 1,
    interacao: false
  },
  {
    numero: 4,
    nome: 'Proximidade Elevada',
    descricao: 'Os animais chegam perto de você, e alguns vêm até os seus pés; '
             + 'se você encarar um deles por alguns segundos, ele pode dar um bote. '
             + 'Baratas e aranhas podem passar perto do seu rosto.',
    instrucao: 'Os animais vão chegar perto, alguns até os seus pés. Se você encarar um deles por alguns '
             + 'segundos, ele pode dar um bote; baratas e aranhas podem passar '
             + 'perto do rosto. Fique o tempo que precisar.',
    proporcao: 0.2,
    quantidade: 10,
    ritmo: 1,
    interacao: false,
    bote: { observacao: 5 },
    passagemRosto: { primeira: 12, intervalo: [16, 26] },
    aosPes: { chegada: 0.35, primeira: 6, intervalo: [9, 15], aoMesmoTempo: 1 }
  },
  {
    numero: 5,
    nome: 'Proximidade e Interação',
    descricao: 'Os animais chegam ao seu alcance, e você pode se aproximar e tocar um deles. '
             + 'Continuam as idas até os seus pés, os botes e as passagens perto do rosto.',
    instrucao: 'Você pode tocar um animal (chegue a menos de 1 metro e '
             + 'selecione-o). Alguns virão até os seus pés, e encarar um deles pode provocar um bote. Avance '
             + 'somente se estiver confortável.',
    proporcao: 0.0,
    quantidade: 15,
    ritmo: 1,
    interacao: true,
    bote: { observacao: 5 },
    passagemRosto: { primeira: 10, intervalo: [14, 22] },
    aosPes: { chegada: 0.3, primeira: 5, intervalo: [6, 11], aoMesmoTempo: 2 }
  }
];

/* ---------------------------------------------------------
   DISTÂNCIA FINAL DE UM NÍVEL PARA UM ANIMAL

   Cada animal tem sua distância mais longe e sua mais próxima.
   A proporção do nível diz onde parar entre as duas:

     proporcao 1   → distanciaLonge
     proporcao 0   → distanciaPerto
     proporcao 0.5 → exatamente no meio
   --------------------------------------------------------- */
function distanciaDoNivel(animal, nivel) {
  const intervalo = animal.distanciaLonge - animal.distanciaPerto;
  return animal.distanciaPerto + intervalo * nivel.proporcao;
}

/* ---------------------------------------------------------
   TAMANHO COM QUE O ANIMAL É MOSTRADO

   Separado do tamanho real de propósito: o real descreve o
   animal, este descreve a apresentação.
   --------------------------------------------------------- */
function tamanhoApresentado(animal) {
  return animal.tamanhoReal * (animal.escalaVisual || 1);
}

/* ---------------------------------------------------------
   QUANTAS CÓPIAS DESTE ANIMAL NESTE NÍVEL

   O nível diz a quantidade base; o animal ajusta. O Nível 1
   é sempre um só, para todos — é o primeiro contato, e ele
   precisa ser igual e previsível para qualquer participante.
   --------------------------------------------------------- */
function quantidadeDoNivel(animal, nivel) {
  const base = nivel.quantidade || 1;

  if (nivel.numero === 1) {
    return 1;
  }

  return Math.max(1, Math.round(base * (animal.fatorQuantidade || 1)));
}

/* ---------------------------------------------------------
   FUNÇÕES DE BUSCA
   Procuram um item pelo identificador e devolvem undefined
   se não encontrarem — quem chama decide o que fazer nesse caso.
   --------------------------------------------------------- */
function buscarAnimal(id) {
  return ANIMAIS.find(function (animal) {
    return animal.id === id;
  });
}

function buscarNivel(numero) {
  return NIVEIS.find(function (nivel) {
    return nivel.numero === Number(numero);
  });
}
