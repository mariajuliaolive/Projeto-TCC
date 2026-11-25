/* =========================================================
   RESULTADOS — o perfil da pessoa ao lado do que ela fez
   ---------------------------------------------------------
   Mostrado no fim, DEPOIS do questionário final (para não
   influenciar as respostas dele).

   O FLUXO QUE ESTA TELA FECHA

     cadastro → questionário de rastreio → experiência nos níveis
     → métricas de cada nível → AQUI: as duas coisas lado a lado

   O QUE ELA NÃO É

   Não é diagnóstico nem avaliação clínica. Ela DESCREVE: põe o
   que a pessoa declarou ao lado do que ela fez, e diz, em
   palavras, se os dois apontam no mesmo sentido. Cada frase diz
   de que números saiu.

   DE ONDE VÊM OS NÚMEROS

   Do próprio navegador (Armazenamento.perfil e .historico):
   uma cópia EXATA do que foi enviado ao banco — o medo
   declarado, as somas do questionário e a linha de métricas de
   cada nível. Nada é recalculado, estimado ou sorteado aqui.

   AS REGRAS (as mesmas descritas no TCC)

   Faixa do medo declarado (0 a 5), só para escolher as palavras:
     0–1 pouco · 2–3 moderado · 4–5 alto

   Sinal de APROXIMAÇÃO (qualquer um):
     - andou mais em direção aos animais do que para longe
       (aproximação > afastamento, com pelo menos 30 cm somados)
     - em algum nível, chegou mais perto do que a distância a
       que os animais chegavam sozinhos
       (distância mínima < distância do nível)

   Sinal de AFASTAMENTO (qualquer um):
     - andou mais para longe do que em direção aos animais
       (afastamento > aproximação, com pelo menos 30 cm somados)
     - recuou duas vezes ou mais num mesmo nível
     - saiu pelo botão "Sair" antes de concluir o nível 5

   Depende de: dados.js, pesquisa.js (IMPACTO).
   ========================================================= */

const FAIXAS_DE_MEDO = [
  { ate: 1, nome: 'pouco' },
  { ate: 3, nome: 'moderado' },
  { ate: 5, nome: 'alto' }
];

/* abaixo disto (m), a pessoa praticamente não andou: comparar
   aproximação com afastamento não diria nada */
const MOVIMENTO_MINIMO = 0.3;

function faixaDoMedo(nota) {
  if (typeof nota !== 'number') {
    return null;
  }
  return FAIXAS_DE_MEDO.find(function (f) { return nota <= f.ate; }).nome;
}

function metros(valor) {
  return typeof valor === 'number' ? valor.toFixed(2).replace('.', ',') + ' m' : '—';
}

function segundos(valor) {
  return typeof valor === 'number' ? valor.toFixed(1).replace('.', ',') + ' s' : '—';
}

/* ---------------------------------------------------------
   montarResultados(perfil, historico, animalId)

   Devolve um objeto com tudo pronto para a tela:
     perfil   o que a pessoa declarou
     niveis   uma linha por nível percorrido com este animal
     sinais   os sinais de aproximação e afastamento, com o
              dado que acendeu cada um
     frases   o texto, frase a frase
   --------------------------------------------------------- */
function montarResultados(perfil, historico, animalId) {
  const animal = buscarAnimal(animalId);
  const nomeAnimal = animal ? animal.nome.toLowerCase() : 'animal';
  /* o rato e o sapo; a cobra, a barata e a aranha */
  const masculino = animalId === 'rato' || animalId === 'sapo';
  const oAnimal = (masculino ? 'o ' : 'a ') + nomeAnimal;
  const doAnimal = (masculino ? 'do ' : 'da ') + nomeAnimal;

  /* ---------- o perfil ---------- */
  const medo = perfil && perfil.medo ? perfil.medo[animalId] : undefined;
  const rastreio = perfil && perfil.rastreio ? perfil.rastreio : null;
  const ehAlvo = Boolean(rastreio && rastreio.animal_alvo === animalId);

  /* ---------- os níveis, na ordem em que foram feitos ---------- */
  const niveis = (historico || [])
    .filter(function (h) { return h.animal === animalId; })
    .sort(function (a, b) { return String(a.inicio).localeCompare(String(b.inicio)); })
    .map(function (h) { return h.metricas; });

  const soma = function (campo) {
    return niveis.reduce(function (t, m) {
      return t + (typeof m[campo] === 'number' ? m[campo] : 0);
    }, 0);
  };

  const aproximou = soma('aproximacao');
  const afastou = soma('afastamento');
  const andouOBastante = aproximou + afastou >= MOVIMENTO_MINIMO;

  /* ---------- os sinais, cada um com o dado que o acendeu ---------- */
  const sinais = { aproximacao: [], afastamento: [] };

  if (andouOBastante && aproximou > afastou) {
    sinais.aproximacao.push(`andou ${metros(aproximou)} em direção aos animais e ${metros(afastou)} para longe`);
  }
  if (andouOBastante && afastou > aproximou) {
    sinais.afastamento.push(`andou ${metros(afastou)} para longe dos animais e ${metros(aproximou)} em direção a eles`);
  }
  niveis.forEach(function (m) {
    if (typeof m.distancia_minima === 'number' && typeof m.distancia_nivel === 'number'
        && m.distancia_minima < m.distancia_nivel) {
      sinais.aproximacao.push(`no nível ${m.nivel}, chegou a ${metros(m.distancia_minima)}, `
        + `quando os animais paravam a ${metros(m.distancia_nivel)}`);
    }
    if (m.recuos >= 2) {
      sinais.afastamento.push(`no nível ${m.nivel}, recuou ${m.recuos} vezes`);
    }
  });
  const ultimo = niveis[niveis.length - 1];
  if (ultimo && ultimo.encerramento === 'sair' && !(ultimo.nivel === NIVEIS.length && ultimo.concluida)) {
    sinais.afastamento.push(`saiu da experiência no nível ${ultimo.nivel}`);
  }

  /* ---------- as frases ---------- */
  const frases = [];

  if (niveis.length) {
    const maior = Math.max.apply(null, niveis.map(function (m) { return m.nivel; }));
    const concluidos = niveis.filter(function (m) { return m.concluida; }).length;
    const fim = concluidos === niveis.length
      ? (niveis.length === 1 ? 'e o concluiu.' : 'e concluiu todos.')
      : concluidos === 0
        ? 'sem concluir nenhum.'
        : `e concluiu ${concluidos}.`;
    frases.push(`Você passou por ${niveis.length} ${niveis.length === 1 ? 'nível' : 'níveis'} `
      + `com ${oAnimal}, chegou ao nível ${maior} de ${NIVEIS.length} ${fim}`);
  }

  if (!andouOBastante && niveis.length) {
    frases.push(`Você praticamente não se deslocou (menos de 30 cm somando todos os níveis): `
      + `os números de aproximação e afastamento não dizem muito neste caso.`);
  }

  /* o perfil ao lado do comportamento */
  const faixa = faixaDoMedo(medo);
  if (faixa && niveis.length) {
    const declarou = `Você declarou ${faixa === 'pouco' ? 'pouco medo' : 'medo ' + faixa} `
      + `(${medo} de 5) ${doAnimal}`;
    const temAprox = sinais.aproximacao.length > 0;
    const temAfast = sinais.afastamento.length > 0;

    if (temAprox && temAfast) {
      frases.push(`${declarou}. No ambiente, houve tanto aproximação quanto afastamento.`);
    } else if (faixa === 'alto' && temAfast) {
      frases.push(`${declarou}, e o seu comportamento no ambiente foi de afastamento: `
        + `o que você declarou e o que você fez apontam no mesmo sentido.`);
    } else if (faixa === 'alto' && temAprox) {
      frases.push(`${declarou} e, mesmo assim, se aproximou dos animais no ambiente.`);
    } else if (faixa === 'pouco' && temAfast) {
      frases.push(`${declarou}, mas no ambiente houve afastamento.`);
    } else if (faixa === 'pouco' && temAprox) {
      frases.push(`${declarou}, e no ambiente se aproximou dos animais: `
        + `o que você declarou e o que você fez apontam no mesmo sentido.`);
    } else if (temAprox) {
      frases.push(`${declarou}, e no ambiente se aproximou dos animais.`);
    } else if (temAfast) {
      frases.push(`${declarou}, e no ambiente houve afastamento.`);
    } else {
      frases.push(`${declarou}. No ambiente, você manteve a distância a que os animais `
        + `chegavam, sem ir até eles nem se afastar.`);
    }
  }

  /* e de que números isso saiu */
  const evidencias = sinais.aproximacao.concat(sinais.afastamento);
  if (faixa && evidencias.length) {
    frases.push('O que mostrou isso: ' + evidencias.join('; ') + '.');
  }

  if (ehAlvo && rastreio && typeof rastreio.total === 'number') {
    frases.push(`${oAnimal.charAt(0).toUpperCase() + oAnimal.slice(1)} foi o animal de maior `
      + `nota no seu questionário; nas frases sobre ele, a soma foi ${rastreio.total} de 40.`);
  }

  /* o tempo para notar os animais que surgiam */
  const latencias = niveis.filter(function (m) { return typeof m.latencia_media === 'number'; });
  if (latencias.length) {
    const media = latencias.reduce(function (t, m) { return t + m.latencia_media; }, 0) / latencias.length;
    frases.push(`Quando um animal surgia, você levou em média ${segundos(media)} para olhar para ele.`);
  }

  /* o desconforto relatado, do primeiro ao último nível em que houve relato */
  const relatos = niveis.filter(function (m) { return typeof m.desconforto_maximo === 'number'; });
  if (relatos.length >= 2) {
    const a = relatos[0];
    const b = relatos[relatos.length - 1];
    frases.push(`O maior desconforto que você relatou foi ${a.desconforto_maximo}/10 no nível ${a.nivel} `
      + `e ${b.desconforto_maximo}/10 no nível ${b.nivel}.`);
  } else if (relatos.length === 1) {
    frases.push(`Você relatou desconforto de até ${relatos[0].desconforto_maximo}/10 no nível ${relatos[0].nivel}.`);
  } else if (niveis.length) {
    frases.push('Você não usou o botão de desconforto durante a experiência.');
  }

  return {
    animal: animal,
    perfil: { medo: medo, faixa: faixa, ehAlvo: ehAlvo, rastreio: rastreio },
    niveis: niveis,
    totais: { aproximou: aproximou, afastou: afastou },
    sinais: sinais,
    frases: frases
  };
}
