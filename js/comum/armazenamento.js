/* =========================================================
   ARMAZENAMENTO — onde os dados da pesquisa ficam
   ---------------------------------------------------------
   Esta é a camada que o orientador chamou de "persistência
   segura". Ela guarda o cadastro dos participantes, as
   respostas dos questionários e as métricas da experiência.

   A ESTRATÉGIA: PRIMEIRO LOCAL, DEPOIS O SERVIDOR

   Tudo é gravado no navegador ANTES de qualquer tentativa de
   envio. Só depois o sistema tenta mandar para o banco.

   Isso não é cautela exagerada. No dia da coleta você vai
   estar num laboratório, com participantes esperando. Se a
   rede oscilar no meio de uma sessão e o sistema estivesse
   mandando tudo direto para o servidor, o dado daquela
   pessoa simplesmente sumiria — e dado de pesquisa perdido
   não se refaz, porque a pessoa já foi embora.

   Gravando local primeiro, três coisas ficam garantidas:

   1. a experiência NUNCA trava por causa de rede;
   2. o dado existe mesmo que o envio falhe;
   3. dá para exportar tudo do próprio navegador, como
      arquivo, e seguir a análise sem servidor nenhum.

   O banco, então, deixa de ser o lugar onde o dado nasce e
   passa a ser para onde ele é copiado. É a ordem certa para
   coleta de campo.

   COMO FALAMOS COM O SUPABASE

   Sem biblioteca. O Supabase expõe as tabelas por uma API
   REST comum, e o navegador já sabe fazer requisição HTTP
   com fetch. Uma dependência a menos para instalar, para
   atualizar e para explicar na banca.
   ========================================================= */

const Armazenamento = (function () {

  /* As chaves do navegador levam prefixo do projeto para não
     esbarrar em nada que outra página tenha guardado. */
  const CHAVE_PARTICIPANTE = 'vr-exposicao:participante';
  const CHAVE_FILA = 'vr-exposicao:fila';

  /* ---------------------------------------------------------
     LER E ESCREVER NO NAVEGADOR

     localStorage pode falhar: navegação anônima, cota cheia,
     permissão negada. Em nenhum desses casos a experiência
     pode quebrar — por isso tudo passa por try/catch e, no
     pior caso, o sistema segue em memória.
     --------------------------------------------------------- */
  let emMemoria = {};

  function ler(chave) {
    try {
      const texto = localStorage.getItem(chave);
      return texto ? JSON.parse(texto) : null;
    } catch (erro) {
      return emMemoria[chave] || null;
    }
  }

  function escrever(chave, valor) {
    emMemoria[chave] = valor;
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
      return true;
    } catch (erro) {
      /* Sem espaço ou sem permissão. O valor continua em
         memória e vale enquanto a aba estiver aberta. */
      console.warn('Armazenamento: não foi possível gravar no navegador.', erro);
      return false;
    }
  }

  /* ---------------------------------------------------------
     IDENTIFICADORES

     Cada participante e cada sessão recebem um identificador
     único, gerado no próprio navegador. Usamos UUID porque
     ele pode ser criado sem consultar o servidor — o que é
     justamente o que permite ao sistema funcionar offline e
     sincronizar depois sem risco de dois participantes
     receberem o mesmo número.
     --------------------------------------------------------- */
  function novoId() {
    if (window.crypto && crypto.randomUUID) {
      return crypto.randomUUID();
    }

    /* Navegador antigo: montamos o UUID à mão. */
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /* ---------------------------------------------------------
     A FILA

     Toda gravação entra numa fila local. Cada item sabe para
     qual tabela vai e se já foi enviado.

     É a fila que torna o envio seguro de repetir: sincronizar
     duas vezes não duplica nada, porque o que já foi some da
     fila.
     --------------------------------------------------------- */
  function fila() {
    return ler(CHAVE_FILA) || [];
  }

  function enfileirar(tabela, linha) {
    const itens = fila();
    itens.push({ tabela: tabela, linha: linha, enviado: false });
    escrever(CHAVE_FILA, itens);
    return linha;
  }

  /* ---------------------------------------------------------
     O PARTICIPANTE

     Fica em localStorage, e não em sessionStorage, de
     propósito: a experiência troca de página a cada nível, e
     o participante precisa sobreviver a isso. Se fosse por
     aba, fechar a aba sem querer no meio da sessão exigiria
     refazer o cadastro.
     --------------------------------------------------------- */
  function participante() {
    return ler(CHAVE_PARTICIPANTE);
  }

  function registrar(dados) {
    const registro = {
      id: novoId(),
      email: dados.email || null,
      sexo: dados.sexo || null,
      nascimento: dados.nascimento || null,
      curso: dados.curso || null,
      usou_vr: dados.usouVR || null,
      consentimento_em: new Date().toISOString(),
      criado_em: new Date().toISOString()
    };

    escrever(CHAVE_PARTICIPANTE, registro);
    enfileirar('participantes', registro);

    return registro;
  }

  function encerrarParticipacao() {
    try {
      localStorage.removeItem(CHAVE_PARTICIPANTE);
    } catch (erro) {
      /* segue sem remover */
    }
    delete emMemoria[CHAVE_PARTICIPANTE];
  }

  /* ---------------------------------------------------------
     RESPOSTAS DOS QUESTIONÁRIOS
     --------------------------------------------------------- */
  function gravarMedoDeclarado(respostas) {
    const quem = participante();
    if (!quem) {
      return null;
    }

    /* Uma linha por animal, e não uma linha com cinco colunas.
       Assim, acrescentar um sexto animal ao estudo não exige
       mexer na estrutura da tabela. */
    Object.keys(respostas).forEach(function (animal) {
      enfileirar('respostas_perfil', {
        id: novoId(),
        participante_id: quem.id,
        animal: animal,
        medo: respostas[animal],
        criado_em: new Date().toISOString()
      });
    });

    guardarNoPerfil({ medo: respostas });
    return respostas;
  }

  /* ---------------------------------------------------------
     O PERFIL E O HISTÓRICO, NO PRÓPRIO NAVEGADOR

     A fila é esvaziada depois do envio: o que foi para o banco
     sai do navegador. Mas a tela de resultados, no fim, precisa
     do medo declarado, do questionário e das medidas de cada
     nível desta pessoa. Por isso uma cópia fica guardada aqui,
     por participante. São os MESMOS números que foram para o
     banco — nada é recalculado nem estimado.
     --------------------------------------------------------- */
  function chaveDe(tipo) {
    const quem = participante();
    return quem ? 'vr-exposicao:' + tipo + ':' + quem.id : null;
  }

  function guardarNoPerfil(dados) {
    const chave = chaveDe('perfil');
    if (chave) {
      escrever(chave, Object.assign({}, ler(chave) || {}, dados));
    }
  }

  function perfil() {
    const chave = chaveDe('perfil');
    return chave ? ler(chave) : null;
  }

  function historico() {
    const chave = chaveDe('historico');
    return (chave && ler(chave)) || [];
  }

  /* A parte 2 do questionário de rastreio (o impacto do medo
     sobre o animal-alvo) e a pergunta sobre experiência
     traumática. Uma linha por participante.

     As somas de cada dimensão vão já calculadas, em colunas
     próprias, para aparecerem prontas no painel do Supabase.
     As respostas frase a frase vão juntas, em "respostas",
     para que qualquer soma possa ser conferida ou refeita. */
  function gravarRastreio(dados) {
    const quem = participante();
    if (!quem) {
      return null;
    }

    /* somarImpacto vem de pesquisa.js */
    const somas = typeof somarImpacto === 'function'
      ? somarImpacto(dados.respostas || {})
      : {};

    guardarNoPerfil({
      rastreio: {
        animal_alvo: dados.animalAlvo || null,
        alvo_por_empate: Boolean(dados.empate),
        trauma: dados.trauma === 'sim' ? true : dados.trauma === 'nao' ? false : null,
        atencao: somas.atencao === undefined ? null : somas.atencao,
        autorregulacao: somas.autorregulacao === undefined ? null : somas.autorregulacao,
        esquiva: somas.esquiva === undefined ? null : somas.esquiva,
        total: somas.total === undefined ? null : somas.total
      }
    });

    return enfileirar('rastreio', {
      id: novoId(),
      participante_id: quem.id,
      animal_alvo: dados.animalAlvo || null,
      alvo_por_empate: Boolean(dados.empate),
      trauma: dados.trauma === 'sim' ? true : dados.trauma === 'nao' ? false : null,
      trauma_qual: dados.traumaQual || null,
      respostas: dados.respostas || {},
      atencao: somas.atencao === undefined ? null : somas.atencao,
      autorregulacao: somas.autorregulacao === undefined ? null : somas.autorregulacao,
      esquiva: somas.esquiva === undefined ? null : somas.esquiva,
      total: somas.total === undefined ? null : somas.total,
      criado_em: new Date().toISOString()
    });
  }

  function gravarQuestionarioFinal(respostas) {
    const quem = participante();
    if (!quem) {
      return null;
    }

    return enfileirar('respostas_finais', {
      id: novoId(),
      participante_id: quem.id,
      respostas: respostas,
      criado_em: new Date().toISOString()
    });
  }

  /* ---------------------------------------------------------
     SESSÕES E MÉTRICAS

     Uma sessão é uma passagem por um nível, com um animal.
     Quem percorre os cinco níveis gera cinco sessões.
     --------------------------------------------------------- */
  function abrirSessao(animal, nivel, dispositivo) {
    const quem = participante();

    const sessao = {
      id: novoId(),
      /* a linha de métricas desta sessão já nasce com nome: é o
         que permite substituir um resumo parcial pelo final */
      idMetricas: novoId(),
      participante_id: quem ? quem.id : null,
      animal: animal,
      nivel: nivel,
      dispositivo: dispositivo || '',
      navegador: navigator.userAgent.slice(0, 200),
      inicio: new Date().toISOString(),
      fim: null,
      concluida: false
    };

    /* a tabela "sessoes" não tem a coluna idMetricas */
    const linha = Object.assign({}, sessao);
    delete linha.idMetricas;
    enfileirar('sessoes', linha);
    return sessao;
  }

  /* ---------------------------------------------------------
     AS MÉTRICAS DE UMA SESSÃO

     Uma linha por sessão, sempre com o mesmo id. Chamada mais
     de uma vez (um resumo parcial quando a página vai para o
     segundo plano, o final ao terminar), a linha que ainda está
     na fila é SUBSTITUÍDA, e não duplicada. Se a parcial já
     tiver sido enviada, o banco recusa a repetida como
     duplicada — e o sincronizar trata isso como entregue.
     --------------------------------------------------------- */
  function registrarMetricas(sessao, metricas, concluida) {
    const linha = Object.assign({
      id: sessao.idMetricas,
      sessao_id: sessao.id,
      participante_id: sessao.participante_id,
      animal: sessao.animal,
      nivel: sessao.nivel,
      fim: new Date().toISOString(),
      concluida: Boolean(concluida)
    }, metricas);

    const itens = fila();
    const existente = itens.find(function (i) {
      return i.tabela === 'metricas' && i.linha.id === linha.id && !i.enviado;
    });
    if (existente) {
      existente.linha = linha;
      escrever(CHAVE_FILA, itens);
    } else {
      enfileirar('metricas', linha);
    }

    /* e a cópia para a tela de resultados */
    const chave = chaveDe('historico');
    if (chave) {
      const lista = (ler(chave) || []).filter(function (h) {
        return h.sessao_id !== sessao.id;
      });
      lista.push({ sessao_id: sessao.id, animal: sessao.animal, nivel: sessao.nivel,
                   inicio: sessao.inicio, metricas: linha });
      escrever(chave, lista);
    }
    return linha;
  }

  function gravarEvento(sessao, tipo, dado, instante) {
    if (!sessao) {
      return;
    }

    enfileirar('eventos', {
      id: novoId(),
      sessao_id: sessao.id,
      tipo: tipo,
      dado: dado || {},
      instante: Math.round(instante || 0)
    });
  }

  /* ---------------------------------------------------------
     ENVIO PARA O SUPABASE

     O Supabase publica cada tabela num endereço REST. Mandar
     uma linha é um POST com duas chaves no cabeçalho: a
     chave pública do projeto e a autorização.

     A chave usada aqui é a ANÔNIMA, que é pública por
     natureza — ela vai no código que o navegador baixa, e
     não há como escondê-la numa aplicação estática. Quem
     protege os dados não é ela, e sim a política de acesso
     declarada no banco: permitir INSERIR e proibir LER.
     Qualquer pessoa pode enviar uma resposta; ninguém pode
     recuperar as respostas de outra. Está no esquema.sql.
     --------------------------------------------------------- */
  function configurado() {
    return typeof SUPABASE !== 'undefined'
        && Boolean(SUPABASE.url)
        && Boolean(SUPABASE.chave);
  }

  /* O endereço é limpo antes de ser usado, porque o painel do
     Supabase mostra mais de uma forma dele e as duas são fáceis
     de copiar:

       https://abc.supabase.co            ← a que queremos
       https://abc.supabase.co/rest/v1/   ← também aparece lá

     Com a segunda, o caminho final ficaria
     /rest/v1//rest/v1/participantes e devolveria 404 — um erro
     que não diz o motivo. Tirar o /rest/v1 e as barras do fim
     custa uma linha e evita essa armadilha. */
  function endereco(tabela) {
    const base = SUPABASE.url
      .trim()
      .replace(/\/+$/, '')           // barras no fim
      .replace(/\/rest\/v1$/, '');    // o caminho da API, se veio junto

    return base + '/rest/v1/' + tabela;
  }

  /* ---------------------------------------------------------
     OS CABEÇALHOS

     O Supabase mudou o formato das chaves, e os dois formatos
     convivem. Isso muda o que pode ser enviado:

       antigo  a chave é um JWT e começa com "eyJ". Vai no
               cabeçalho apikey E também em Authorization.

       novo    a chave começa com "sb_publishable_" e NÃO é um
               JWT. Vai só no apikey. Mandar em Authorization
               faz o servidor tentar lê-la como JWT e devolver
               erro.

     Como o apikey serve aos dois, ele vai sempre; o
     Authorization só entra quando a chave tem cara de JWT.
     Assim o sistema funciona com a chave que você tiver hoje
     e continua funcionando se você trocar depois. */
  function cabecalhos() {
    const cabecalho = {
      'apikey': SUPABASE.chave,
      'Content-Type': 'application/json',
      /* pede ao servidor que não devolva a linha criada: não
         precisamos dela, e pedir de volta exigiria permissão de
         leitura, que de propósito não damos */
      'Prefer': 'return=minimal'
    };

    if (SUPABASE.chave.startsWith('eyJ')) {
      cabecalho['Authorization'] = 'Bearer ' + SUPABASE.chave;
    }

    return cabecalho;
  }

  /* Cada envio tem no máximo 10 s. Sem limite, uma rede que
     aceita a conexão e não responde deixava o envio (e o
     "Enviando…" na tela) parado para sempre. Estourado o tempo,
     conta como rede caída: a linha fica na fila. */
  const LIMITE_DO_ENVIO = 10000;

  async function enviarLinha(tabela, linha) {
    const controle = typeof AbortController === 'function' ? new AbortController() : null;
    const relogio = controle ? setTimeout(function () { controle.abort(); }, LIMITE_DO_ENVIO) : null;
    let resposta;
    try {
      resposta = await fetch(endereco(tabela), {
        method: 'POST',
        headers: cabecalhos(),
        body: JSON.stringify(linha),
        signal: controle ? controle.signal : undefined
      });
    } finally {
      clearTimeout(relogio);
    }

    if (!resposta.ok) {
      const detalhe = await resposta.text();
      const erro = new Error(`${tabela}: ${resposta.status} ${detalhe.slice(0, 200)}`);
      erro.respondido = true;   // o banco respondeu: a rede está de pé
      /* "já existe uma linha com este id": ela chegou antes (um
         envio cuja resposta se perdeu, ou o resumo parcial de
         uma sessão). Não é falha. */
      erro.duplicada = resposta.status === 409 || detalhe.indexOf('23505') !== -1;
      throw erro;
    }
  }

  /* Devolve quantas linhas foram enviadas e quantas ficaram.
     Nunca lança erro: falha de envio é situação prevista, não
     é exceção. */
  async function sincronizar() {
    if (!configurado()) {
      return { enviadas: 0, pendentes: pendentes(), motivo: 'sem configuração' };
    }

    const itens = fila();
    const entregues = [];

    /* As tabelas têm dependência entre si: uma sessão aponta
       para um participante. Enviar na ordem em que foram
       criadas respeita isso naturalmente, porque o cadastro
       sempre acontece antes da experiência. */
    for (const item of itens) {
      if (item.enviado) {
        continue;
      }

      try {
        await enviarLinha(item.tabela, item.linha);
        entregues.push(item.linha.id);
      } catch (erro) {
        if (erro.duplicada) {
          entregues.push(item.linha.id);
          continue;
        }
        console.warn('Armazenamento: envio falhou, fica na fila.', erro.message);

        /* Dois casos diferentes:

           - a REDE caiu (o fetch nem recebeu resposta): parar,
             porque as próximas falhariam do mesmo jeito;

           - o BANCO respondeu com erro (por exemplo, uma tabela
             nova que ainda não foi criada no Supabase): esta
             linha fica na fila, mas as seguintes seguem. Sem
             isso, uma tabela esquecida seguraria todas as
             sessões e métricas atrás dela. */
        if (erro.respondido) {
          continue;
        }
        break;
      }
    }

    /* ---------- devolver a fila sem perder o que chegou agora ----------

       A fila é LIDA DE NOVO aqui, em vez de reaproveitar a cópia
       de cima. Entre o começo do envio e este ponto houve espera
       de rede, e durante essa espera a experiência continua
       gravando: um animal encontrado, um desconforto relatado,
       o fim de um nível.

       Reescrever a cópia antiga apagaria tudo isso — em
       silêncio, sem erro nenhum. Foi o que aconteceu num teste:
       o evento de início do nível sumia toda vez que o envio
       falhava, porque a rede demorava a desistir e a gravação
       acontecia no meio.

       Por isso tiramos da fila ATUAL apenas as linhas cujos
       identificadores foram confirmados. */
    const agora = fila();
    escrever(CHAVE_FILA, agora.filter(function (i) {
      return entregues.indexOf(i.linha.id) === -1;
    }));

    return { enviadas: entregues.length, pendentes: pendentes() };
  }

  function pendentes() {
    return fila().filter(function (i) { return !i.enviado; }).length;
  }

  /* ---------------------------------------------------------
     TESTE DE LIGAÇÃO

     Grava uma linha de teste e diz o que aconteceu, em
     português. Serve para conferir a configuração ANTES do dia
     da coleta, em vez de descobrir na hora que algo está
     errado.

     Quem usa normalmente é a página
     ferramentas/teste-banco.html, que mostra o resultado com
     botão e em português. Também funciona no console.

     Devolve { ok, mensagem, causa } para quem chamou poder
     mostrar o erro na tela, sem obrigar a abrir o console.
     --------------------------------------------------------- */
  async function testar() {
    if (!configurado()) {
      return {
        ok: false,
        mensagem: 'Falta preencher url e chave em configuracao.js.',
        causa: 'configuracao'
      };
    }

    const linha = {
      id: novoId(),
      email: 'teste-de-ligacao@exemplo.invalido',
      sexo: 'nao_informado',
      consentimento_em: new Date().toISOString()
    };

    try {
      await enviarLinha('participantes', linha);
      console.log('Ligação com o banco funcionando.');
      return { ok: true, mensagem: 'Ligação com o banco funcionando.' };
    } catch (erro) {
      const texto = erro.message;
      console.log('A ligação falhou:', texto);

      /* Cada código de erro aponta para um conserto diferente, e
         num lugar diferente. Separá-los aqui poupa quem está
         configurando de procurar no lugar errado. */
      let causa = 'desconhecida';

      if (texto.includes('401') || texto.includes('403')
          || texto.includes('JWS') || texto.includes('API key')) {
        causa = 'chave';
      } else if (texto.includes('404')) {
        causa = 'endereco';
      } else if (texto.includes('42501') || texto.includes('policy')
                 || texto.includes('row-level')) {
        causa = 'politica';
      } else if (texto.includes('Failed to fetch')
                 || texto.includes('NetworkError')) {
        causa = 'rede';
      }

      return { ok: false, mensagem: texto, causa: causa };
    }
  }

  /* ---------------------------------------------------------
     EXPORTAÇÃO

     A saída de emergência, e também o caminho normal se você
     decidir não usar banco nenhum: baixa tudo o que está no
     navegador como um arquivo.

     Vale guardar este arquivo ao fim de cada sessão de
     testes, mesmo com o banco funcionando. Custa um clique e
     é a sua cópia de segurança.
     --------------------------------------------------------- */
  function tudo() {
    return {
      exportado_em: new Date().toISOString(),
      participante: participante(),
      fila: fila()
    };
  }

  function baixar() {
    const quem = participante();
    const nome = 'coleta-' + (quem ? quem.id.slice(0, 8) : 'sem-cadastro')
               + '-' + new Date().toISOString().slice(0, 10) + '.json';

    const arquivo = new Blob([JSON.stringify(tudo(), null, 2)],
                             { type: 'application/json' });
    const endereco = URL.createObjectURL(arquivo);

    const link = document.createElement('a');
    link.href = endereco;
    link.download = nome;
    link.click();

    URL.revokeObjectURL(endereco);
    return nome;
  }

  /* ---------------------------------------------------------
     O que fica visível para o resto do sistema.
     --------------------------------------------------------- */
  return {
    participante: participante,
    registrar: registrar,
    encerrarParticipacao: encerrarParticipacao,

    gravarMedoDeclarado: gravarMedoDeclarado,
    gravarRastreio: gravarRastreio,
    gravarQuestionarioFinal: gravarQuestionarioFinal,

    abrirSessao: abrirSessao,
    registrarMetricas: registrarMetricas,
    perfil: perfil,
    historico: historico,
    gravarEvento: gravarEvento,

    sincronizar: sincronizar,
    pendentes: pendentes,
    configurado: configurado,
    testar: testar,

    tudo: tudo,
    baixar: baixar
  };

})();
