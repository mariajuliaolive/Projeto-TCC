/* =========================================================
   ÁREA DO PESQUISADOR (admin.html)
   ---------------------------------------------------------
   O FLUXO

     participante faz a experiência → o navegador dele grava as
     linhas no banco (armazenamento.js) → ESTA página, com a
     conta da pesquisadora, lê essas linhas e as organiza.

   QUEM PODE LER

   A chave pública do site só INSERE (supabase/esquema.sql).
   Ler exige entrar com e-mail e senha (Supabase Auth) numa
   conta cadastrada em "administradores" (supabase/admin.sql).
   A regra está no banco, não aqui: mesmo que alguém altere este
   arquivo no próprio navegador, o banco não devolve nada a quem
   não é administrador.

   A sessão fica em sessionStorage: some quando a aba é fechada.

   "TEMPO REAL"

   A página relê o banco a cada 20 segundos (pode ser desligado)
   e mostra quantos registros novos chegaram. Não é transmissão
   instantânea; é atualização periódica, declarada como tal.

   O QUE ESTA PÁGINA NÃO FAZ

   Não altera nem apaga dados, não recalcula métricas (mostra as
   que metricas.js gravou) e não faz diagnóstico. As frases do
   detalhe de cada participante são as mesmas da tela de
   resultados (resultados.js), com as mesmas regras.

   Depende de: configuracao.js (SUPABASE), dados.js (ANIMAIS,
   NIVEIS), pesquisa.js (QUESTIONARIO_FINAL, PERGUNTAS_ABERTAS,
   IMPACTO, CAMPOS_CADASTRO, idadeEm), resultados.js
   (montarResultados).
   ========================================================= */

(function () {
  'use strict';

  const INTERVALO_ATUALIZACAO = 20000;   // ms
  const POR_PAGINA = 1000;               // limite padrão do Supabase por pedido
  const LINHAS_HISTORICO = 100;          // linhas mostradas de cada vez
  const CHAVE_SESSAO = 'vr-exposicao:admin-sessao';

  /* cor fixa de cada animal (paleta categórica validada para o
     fundo escuro do site; a cor segue o animal, nunca a posição) */
  const COR_ANIMAL = {
    cobra: '#338ced', rato: '#e76624', barata: '#00a888', aranha: '#d28e05', sapo: '#e24d8b'
  };
  const COR_SERIE = '#338ced';

  /* faixas etárias (idade no dia do consentimento) */
  const FAIXAS = [
    { id: 'ate19', nome: 'até 19', ate: 19 },
    { id: '20a24', nome: '20 a 24', ate: 24 },
    { id: '25a29', nome: '25 a 29', ate: 29 },
    { id: '30a39', nome: '30 a 39', ate: 39 },
    { id: '40mais', nome: '40 ou mais', ate: Infinity }
  ];
  const SEM_IDADE = { id: 'sem', nome: 'sem data' };
  function faixaDe(idade) {
    if (!numero(idade)) { return SEM_IDADE; }
    return FAIXAS.find(function (f) { return idade <= f.ate; });
  }

  /* os momentos-chave medidos pelo medidor (metricas.js) */
  const TIPOS_DE_REACAO = [
    { id: 'pes', nome: 'Chegou aos pés' },
    { id: 'bote', nome: 'Bote' },
    { id: 'rosto', nome: 'Passou perto do rosto' },
    { id: 'armario', nome: 'Abriu o armário' }
  ];
  /* o dispositivo muda o sentido de algumas medidas: no computador a
     cabeça gira pelo mouse e recuar é apertar uma tecla; no celular e
     no VR Box o giro é o da cabeça e recuar é usar o controle; só nos
     óculos o recuo é um passo. Agitação, sobressalto e recuos se
     comparam DENTRO de cada dispositivo. */
  const DISPOSITIVOS = [
    { id: 'computador', nome: 'Computador' },
    { id: 'celular', nome: 'Celular' },
    { id: 'vrbox', nome: 'VR Box' },
    { id: 'oculos', nome: 'Óculos de RV' }
  ];
  function nomeDispositivo(id) {
    const d = DISPOSITIVOS.find(function (x) { return x.id === id; });
    return d ? d.nome : (id || 'não informado');
  }

  const NOME_DA_REACAO = { recuou: 'recuou', desviou: 'desviou o olhar', permaneceu: 'permaneceu' };
  const COR_DA_REACAO = { recuou: '#e76624', desviou: '#d28e05', permaneceu: '#338ced' };

  /* final.js grava o questionário final como { escala: {presenca: 7,
     ...}, texto: {interromperia: '...', mudaria: '...'}, animal,
     nivel_alcancado, motivo_saida, invertidas }. O painel lê as
     respostas por id (r.presenca, r.mudaria): aqui as notas e os
     textos sobem para o primeiro nível, e o resto continua lá. Uma
     linha já plana (formato antigo) passa sem mudança. */
  function comRespostasPlanas(linha) {
    const r = linha && linha.respostas;
    if (!r || (typeof r.escala !== 'object' && typeof r.texto !== 'object')) { return linha; }
    return Object.assign({}, linha, { respostas: Object.assign({}, r, r.escala || {}, r.texto || {}) });
  }

  /* ÍNDICE DE PERMANÊNCIA AOS PÉS (0 a 100), por ida do animal aos pés.
     Média simples de três componentes, todos medidos em toda janela:
       ficou     1 - recuo/0,5 m   (não se afastar = 1; 50 cm ou mais = 0)
       olhou     fração da janela olhando o animal (0 a 1)
       calma     1 sem sobressalto, 0 com sobressalto
     O desconforto NÃO entra: só existe quando a pessoa relata, e o
     índice de quem relatou e de quem não relatou deixaria de ser
     comparável. Ele é mostrado ao lado. Os pesos iguais, o limite de
     0,5 m e contar o olhar como permanência são escolhas deste
     trabalho: o índice é descritivo, sem validação clínica, e só se
     compara dentro do mesmo dispositivo. */
  function indicePes(r) {
    if (!r || r.tipo !== 'pes') { return null; }
    const partes = [];
    if (numero(r.recuo_m)) { partes.push(1 - Math.min(Math.max(r.recuo_m, 0) / 0.5, 1)); }
    if (numero(r.olhando)) { partes.push(Math.min(Math.max(r.olhando, 0), 1)); }
    if (typeof r.sobressalto === 'boolean') { partes.push(r.sobressalto ? 0 : 1); }
    return partes.length ? Math.round(100 * media(partes)) : null;
  }

  const ENCERRAMENTOS = {
    proximo: 'avançou', concluiu: 'concluiu', sair: 'saiu', saiu: 'saiu',
    interrompida: 'interrompida', fechou: 'fechou a página', reiniciou: 'reiniciou'
  };

  /* ---------------------------------------------------------
     1. PEQUENAS FERRAMENTAS
     --------------------------------------------------------- */
  const $ = function (seletor) { return document.querySelector(seletor); };

  /* Cria um elemento. Texto entra SEMPRE como nó de texto: as
     respostas abertas e outros campos vêm de participantes, e
     nunca são interpretados como HTML. */
  function el(tag, atributos) {
    const elemento = document.createElement(tag);
    Object.entries(atributos || {}).forEach(function ([nome, valor]) {
      if (valor === undefined || valor === null || valor === false) { return; }
      if (nome === 'classe') { elemento.className = valor; }
      else if (nome === 'texto') { elemento.textContent = valor; }
      else if (nome.startsWith('on')) { elemento.addEventListener(nome.slice(2), valor); }
      else { elemento.setAttribute(nome, valor === true ? '' : valor); }
    });
    for (let i = 2; i < arguments.length; i++) {
      const filho = arguments[i];
      if (filho === null || filho === undefined || filho === false) { continue; }
      if (Array.isArray(filho)) {
        filho.forEach(function (f) { if (f) { elemento.append(f); } });
      } else {
        elemento.append(filho);
      }
    }
    return elemento;
  }

  const svgNS = 'http://www.w3.org/2000/svg';
  function svg(tag, atributos) {
    const elemento = document.createElementNS(svgNS, tag);
    Object.entries(atributos || {}).forEach(function ([nome, valor]) {
      if (nome === 'texto') { elemento.textContent = valor; }
      else { elemento.setAttribute(nome, valor); }
    });
    return elemento;
  }

  const numero = function (v) { return typeof v === 'number' && isFinite(v); };
  function fmt(v, casas, unidade) {
    if (!numero(v)) { return '–'; }
    return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
      + (unidade ? ' ' + unidade : '');
  }
  function duracao(segundos) {
    if (!numero(segundos)) { return '–'; }
    const s = Math.round(segundos);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const dd = function (n) { return String(n).padStart(2, '0'); };
    return (h ? h + ':' + dd(m) : m) + ':' + dd(r);
  }
  function duracaoPorExtenso(segundos) {
    if (!numero(segundos)) { return '–'; }
    const s = Math.round(segundos);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    if (h) { return h + ' h ' + m + ' min'; }
    return m ? m + ' min ' + r + ' s' : r + ' s';
  }
  function dataHora(iso) {
    if (!iso) { return '–'; }
    const d = new Date(iso);
    return isNaN(d) ? '–' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function media(lista) {
    const v = lista.filter(numero);
    return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null;
  }
  const nomeAnimal = function (id) { const a = buscarAnimal(id); return a ? a.nome : (id || '–'); };
  function rotuloDeOpcao(campo, valor) {
    const c = CAMPOS_CADASTRO.find(function (x) { return x.id === campo; });
    const o = c && c.opcoes ? c.opcoes.find(function (x) { return x.valor === valor; }) : null;
    return o ? o.rotulo : (valor || '–');
  }

  /* ---------------------------------------------------------
     2. CONVERSA COM O SUPABASE (Auth + REST), sem biblioteca
     --------------------------------------------------------- */
  const BASE = SUPABASE.url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  let sessao = lerSessao();

  function lerSessao() {
    try { return JSON.parse(sessionStorage.getItem(CHAVE_SESSAO)); } catch (e) { return null; }
  }
  function guardarSessao(s) {
    sessao = s;
    try {
      if (s) { sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(s)); }
      else { sessionStorage.removeItem(CHAVE_SESSAO); }
    } catch (e) { /* segue só em memória */ }
  }

  async function pedirToken(tipo, corpo) {
    const resposta = await fetch(BASE + '/auth/v1/token?grant_type=' + tipo, {
      method: 'POST',
      headers: { 'apikey': SUPABASE.chave, 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo)
    });
    const dados = await resposta.json().catch(function () { return {}; });
    if (!resposta.ok) {
      const erro = new Error(dados.error_description || dados.msg || dados.message || 'falha ao entrar');
      erro.status = resposta.status;
      throw erro;
    }
    return {
      acesso: dados.access_token,
      renovacao: dados.refresh_token,
      expira: Date.now() + (dados.expires_in || 3600) * 1000,
      email: dados.user && dados.user.email
    };
  }

  async function renovar() {
    if (!sessao || !sessao.renovacao) { throw new Error('sem sessão'); }
    const nova = await pedirToken('refresh_token', { refresh_token: sessao.renovacao });
    nova.email = nova.email || sessao.email;
    guardarSessao(nova);
  }

  /* GET numa tabela, com o token da pesquisadora. Busca em
     páginas de 1000 linhas até acabar: o Supabase devolve no
     máximo isso por pedido, e um estudo com eventos passa disso
     rápido. */
  async function lerTabela(tabela, consulta) {
    const linhas = [];
    for (let inicio = 0; ; inicio += POR_PAGINA) {
      const url = BASE + '/rest/v1/' + tabela + '?' + (consulta || 'select=*')
        + '&order=id.asc&limit=' + POR_PAGINA + '&offset=' + inicio;
      const pagina = await pedirComToken(url);
      linhas.push.apply(linhas, pagina);
      if (pagina.length < POR_PAGINA) { return linhas; }
    }
  }

  async function pedirComToken(url, segundaVez) {
    if (sessao && sessao.expira - Date.now() < 60000 && !segundaVez) {
      await renovar();
    }
    const resposta = await fetch(url, {
      headers: { 'apikey': SUPABASE.chave, 'Authorization': 'Bearer ' + (sessao && sessao.acesso) }
    });
    if (resposta.status === 401 && !segundaVez) {
      await renovar();
      return pedirComToken(url, true);
    }
    if (!resposta.ok) {
      const texto = await resposta.text().catch(function () { return ''; });
      const erro = new Error('HTTP ' + resposta.status + ' ' + texto.slice(0, 160));
      erro.status = resposta.status;
      throw erro;
    }
    return resposta.json();
  }

  async function ehAdministrador() {
    const linhas = await pedirComToken(BASE + '/rest/v1/administradores?select=user_id');
    return Array.isArray(linhas) && linhas.length > 0;
  }

  /* ---------------------------------------------------------
     3. ENTRAR E SAIR
     --------------------------------------------------------- */
  const telaEntrada = $('#telaEntrada');
  const painel = $('#painel');
  const mensagemEntrada = $('#mensagemEntrada');

  $('#formEntrada').addEventListener('submit', async function (evento) {
    evento.preventDefault();
    const email = $('#campoEmail').value.trim();
    const senha = $('#campoSenha').value;
    if (!email || !senha) {
      mensagemEntrada.textContent = 'Informe o e-mail e a senha.';
      return;
    }
    $('#botaoEntrar').disabled = true;
    mensagemEntrada.textContent = 'Entrando…';
    try {
      guardarSessao(await pedirToken('password', { email: email, password: senha }));
      $('#campoSenha').value = '';
      await abrirPainel();
    } catch (erro) {
      guardarSessao(null);
      mensagemEntrada.textContent = erro.status === 400
        ? 'E-mail ou senha incorretos.'
        : 'Não foi possível entrar: ' + erro.message;
    } finally {
      $('#botaoEntrar').disabled = false;
    }
  });

  $('#botaoSair').addEventListener('click', sair);

  async function sair() {
    pararAtualizacao();
    if (sessao) {
      fetch(BASE + '/auth/v1/logout', {
        method: 'POST',
        headers: { 'apikey': SUPABASE.chave, 'Authorization': 'Bearer ' + sessao.acesso }
      }).catch(function () {});
    }
    guardarSessao(null);
    dados = null;
    painel.hidden = true;
    $('#conta').hidden = true;
    telaEntrada.hidden = false;
    mensagemEntrada.textContent = '';
  }

  async function abrirPainel() {
    let admin = false;
    try {
      admin = await ehAdministrador();
    } catch (erro) {
      if (erro.status === 404 || /administradores/.test(erro.message)) {
        mensagemEntrada.textContent = 'O banco ainda não tem a tabela de administradores: '
          + 'rode supabase/admin.sql no SQL Editor do Supabase.';
      } else {
        mensagemEntrada.textContent = 'Não foi possível conferir o acesso: ' + erro.message;
      }
      guardarSessao(null);
      return;
    }
    if (!admin) {
      mensagemEntrada.textContent = 'Esta conta entrou, mas não está cadastrada como '
        + 'administradora. Veja o passo 4 de supabase/admin.sql.';
      guardarSessao(null);
      return;
    }
    telaEntrada.hidden = true;
    painel.hidden = false;
    $('#conta').hidden = false;
    $('#contaEmail').textContent = sessao.email || '';
    await atualizar();
    programarAtualizacao();
  }

  /* ---------------------------------------------------------
     4. OS DADOS, ORGANIZADOS
     --------------------------------------------------------- */
  let dados = null;
  let jaVistos = null;   // ids conhecidos na leitura anterior

  async function atualizar() {
    const estado = $('#estadoSincronia');
    painel.classList.add('adm-painel--lendo');
    estado.textContent = 'Atualizando…';
    try {
      const [participantes, perfis, rastreios, sessoes, metricas, finais, analise] = await Promise.all([
        lerTabela('participantes'),
        lerTabela('respostas_perfil'),
        lerTabela('rastreio'),
        lerTabela('sessoes'),
        lerTabela('metricas'),
        lerTabela('respostas_finais'),
        /* só os eventos que entram nas contas (os demais, que são
           muitos, só no detalhe e na exportação) */
        lerTabela('eventos', 'select=id,sessao_id,tipo,dado,instante&tipo=in.(reacao,resumo-do-nivel,encarado)')
      ]);
      const novo = organizar({ participantes, perfis, rastreios, sessoes, metricas, finais, analise });

      /* quantos registros chegaram desde a leitura anterior */
      const ids = new Set([].concat(participantes, sessoes, metricas, finais, rastreios).map(function (l) { return l.id; }));
      let chegaram = 0;
      if (jaVistos) { ids.forEach(function (id) { if (!jaVistos.has(id)) { chegaram++; } }); }
      jaVistos = ids;

      dados = novo;
      preencherFiltros();
      desenharTudo();
      const hora = new Date().toLocaleTimeString('pt-BR');
      estado.textContent = 'Atualizado às ' + hora
        + (chegaram ? ' · ' + chegaram + (chegaram === 1 ? ' registro novo' : ' registros novos') : '');
      $('#pontoSincronia').className = 'adm-sincronia__ponto' + (chegaram ? ' adm-sincronia__ponto--novo' : '');
    } catch (erro) {
      if (erro.status === 401 || /sem sessão/.test(erro.message)) {
        await sair();
        mensagemEntrada.textContent = 'A sessão expirou. Entre de novo.';
        return;
      }
      estado.textContent = 'Falha ao atualizar (' + erro.message + '). Os dados mostrados são da leitura anterior.';
      $('#pontoSincronia').className = 'adm-sincronia__ponto adm-sincronia__ponto--erro';
    } finally {
      painel.classList.remove('adm-painel--lendo');
    }
  }

  /* Junta as tabelas: cada sessão com a sua linha de métricas e
     o seu participante; cada participante com o perfil, o
     rastreio, as sessões e o questionário final. */
  function organizar(t) {
    const porId = new Map();
    t.participantes.forEach(function (p) {
      const idade = p.nascimento ? idadeEm(p.nascimento, p.consentimento_em || p.criado_em) : null;
      porId.set(p.id, { linha: p, codigo: p.codigo || '(sem código)', medo: {}, rastreio: null,
                        sessoes: [], final: null, idade: numero(idade) ? idade : null, faixa: faixaDe(idade) });
    });
    const participante = function (id) {
      if (!porId.has(id)) {   // linha órfã: aparece, mas sinalizada
        porId.set(id, { linha: { id: id }, codigo: '(sem cadastro)', medo: {}, rastreio: null, sessoes: [], final: null,
                        idade: null, faixa: SEM_IDADE });
      }
      return porId.get(id);
    };
    t.perfis.forEach(function (r) { if (r.participante_id) { participante(r.participante_id).medo[r.animal] = r.medo; } });
    t.rastreios.forEach(function (r) {
      if (!r.participante_id) { return; }
      const p = participante(r.participante_id);
      if (!p.rastreio || String(r.criado_em) > String(p.rastreio.criado_em)) { p.rastreio = r; }
    });
    t.finais.forEach(function (r) {
      if (!r.participante_id) { return; }
      const p = participante(r.participante_id);
      if (!p.final || String(r.criado_em) > String(p.final.criado_em)) { p.final = comRespostasPlanas(r); }
    });

    const metricaDaSessao = new Map();
    t.metricas.forEach(function (m) { metricaDaSessao.set(m.sessao_id, m); });
    /* reações, resumo extra e "encarado", por sessão */
    const daSessao = new Map();
    (t.analise || []).forEach(function (e) {
      const d = daSessao.get(e.sessao_id) || { reacoes: [], extra: null, encarado: { percebeu: 0, desistiu: 0 } };
      if (e.tipo === 'reacao' && e.dado) { d.reacoes.push(e.dado); }
      if (e.tipo === 'resumo-do-nivel') { d.extra = e.dado || null; }
      if (e.tipo === 'encarado' && e.dado && d.encarado[e.dado.fase] !== undefined) { d.encarado[e.dado.fase]++; }
      daSessao.set(e.sessao_id, d);
    });

    const sessoes = t.sessoes.map(function (s) {
      const m = metricaDaSessao.get(s.id) || {};
      const sessaoCompleta = {
        id: s.id,
        participante: s.participante_id ? participante(s.participante_id) : null,
        animal: s.animal || m.animal,
        nivel: s.nivel || m.nivel,
        dispositivo: s.dispositivo,
        navegador: s.navegador,
        inicio: s.inicio,
        fim: s.fim || m.fim,
        concluida: Boolean(s.concluida || m.concluida),
        temMetricas: metricaDaSessao.has(s.id),
        m: m,
        reacoes: (daSessao.get(s.id) || {}).reacoes || [],
        extra: (daSessao.get(s.id) || {}).extra || null,
        encarado: (daSessao.get(s.id) || {}).encarado || { percebeu: 0, desistiu: 0 }
      };
      if (sessaoCompleta.participante) { sessaoCompleta.participante.sessoes.push(sessaoCompleta); }
      return sessaoCompleta;
    }).sort(function (a, b) { return String(b.inicio).localeCompare(String(a.inicio)); });

    const participantes = Array.from(porId.values()).sort(function (a, b) {
      return String(a.codigo).localeCompare(String(b.codigo), 'pt-BR', { numeric: true });
    });
    return { participantes: participantes, sessoes: sessoes };
  }

  /* ---------------------------------------------------------
     5. FILTROS (valem para tudo: indicadores, gráficos, tabelas)
     --------------------------------------------------------- */
  const filtros = { periodo: $('#filtroPeriodo'), participante: $('#filtroParticipante'),
                    animal: $('#filtroAnimal'), nivel: $('#filtroNivel'), faixa: $('#filtroFaixa'),
                    dispositivo: $('#filtroDispositivo') };

  function preencherFiltros() {
    const manter = function (select, opcoes) {
      const atual = select.value;
      const primeira = select.options[0];
      select.replaceChildren(primeira);
      opcoes.forEach(function (o) { select.append(el('option', { value: o.valor, texto: o.rotulo })); });
      select.value = opcoes.some(function (o) { return o.valor === atual; }) ? atual : '';
    };
    manter(filtros.participante, dados.participantes.map(function (p) { return { valor: p.linha.id, rotulo: p.codigo }; }));
    if (filtros.animal.options.length === 1) {
      manter(filtros.animal, ANIMAIS.map(function (a) { return { valor: a.id, rotulo: a.nome }; }));
      manter(filtros.nivel, NIVEIS.map(function (n) { return { valor: String(n.numero), rotulo: n.numero + ' · ' + n.nome }; }));
      manter(filtros.faixa, FAIXAS.concat([SEM_IDADE]).map(function (f) { return { valor: f.id, rotulo: f.nome }; }));
      manter(filtros.dispositivo, DISPOSITIVOS.map(function (d) { return { valor: d.id, rotulo: d.nome }; }));
    }
  }

  Object.values(filtros).forEach(function (s) { s.addEventListener('change', function () { if (dados) { desenharTudo(); } }); });
  $('#limparFiltros').addEventListener('click', function () {
    Object.values(filtros).forEach(function (s) { s.value = s === filtros.periodo ? 'tudo' : ''; });
    if (dados) { desenharTudo(); }
  });

  function dentroDoPeriodo(iso) {
    const p = filtros.periodo.value;
    if (p === 'tudo') { return true; }
    if (!iso) { return false; }
    const d = new Date(iso);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    if (p === 'hoje') { return d >= hoje; }
    return d >= new Date(hoje.getTime() - (Number(p) - 1) * 86400000);
  }

  function sessoesFiltradas() {
    return dados.sessoes.filter(function (s) {
      return (!filtros.participante.value || (s.participante && s.participante.linha.id === filtros.participante.value))
        && (!filtros.animal.value || s.animal === filtros.animal.value)
        && (!filtros.nivel.value || String(s.nivel) === filtros.nivel.value)
        && (!filtros.faixa.value || (s.participante && s.participante.faixa.id === filtros.faixa.value))
        && (!filtros.dispositivo.value || s.dispositivo === filtros.dispositivo.value)
        && dentroDoPeriodo(s.inicio);
    });
  }

  function participantesFiltrados() {
    return dados.participantes.filter(function (p) {
      if (filtros.participante.value && p.linha.id !== filtros.participante.value) { return false; }
      if (filtros.faixa.value && p.faixa.id !== filtros.faixa.value) { return false; }
      if (filtros.animal.value && !p.sessoes.some(function (s) { return s.animal === filtros.animal.value; })) { return false; }
      if (filtros.nivel.value && !p.sessoes.some(function (s) { return String(s.nivel) === filtros.nivel.value; })) { return false; }
      if (filtros.periodo.value !== 'tudo') {
        const quando = [p.linha.criado_em].concat(p.sessoes.map(function (s) { return s.inicio; }));
        if (!quando.some(dentroDoPeriodo)) { return false; }
      }
      return true;
    });
  }

  function desenharTudo() {
    desenharIndicadores();
    desenharGraficos();
    desenharEtapas();
    desenharHistorico(true);
    desenharExportar();
  }

  /* ---------------------------------------------------------
     6. ABAS
     --------------------------------------------------------- */
  document.querySelectorAll('.adm-aba').forEach(function (aba) {
    aba.addEventListener('click', function () {
      esconderDica();
      document.querySelectorAll('.adm-aba').forEach(function (a) {
        const ativa = a === aba;
        a.setAttribute('aria-selected', String(ativa));
        $('#' + a.getAttribute('aria-controls')).hidden = !ativa;
      });
    });
  });

  /* ---------------------------------------------------------
     7. INDICADORES
     --------------------------------------------------------- */
  function desenharIndicadores() {
    const sessoes = sessoesFiltradas();
    const participantes = participantesFiltrados();
    const iniciaram = new Set(sessoes.map(function (s) { return s.participante && s.participante.linha.id; }).filter(Boolean));
    const nivel5 = new Set(sessoes.filter(function (s) { return s.nivel === 5 && s.concluida; })
      .map(function (s) { return s.participante && s.participante.linha.id; }).filter(Boolean));
    const exposto = sessoes.reduce(function (t, s) { return t + (numero(s.m.tempo_exposto) ? s.m.tempo_exposto : 0); }, 0);
    const finais = participantes.filter(function (p) { return p.final; }).length;
    const desconfortos = sessoes.map(function (s) { return s.m.desconforto_maximo; }).filter(numero);

    const blocos = [
      ['Participantes', participantes.length, 'cadastrados no recorte'],
      ['Fizeram a experiência', iniciaram.size, 'ao menos um nível'],
      ['Concluíram o nível 5', nivel5.size, 'percurso completo'],
      ['Sessões', sessoes.length, sessoes.filter(function (s) { return s.concluida; }).length + ' concluídas'],
      ['Tempo exposto', duracaoPorExtenso(exposto), 'soma, com animal visível'],
      ['Desconforto máximo', fmt(media(desconfortos), 1), desconfortos.length + ' sessões com relato (0 a 10, média)'],
      ['Questionários finais', finais, 'respondidos'],
      (function () {
        const pes = [].concat.apply([], sessoes.map(function (s) { return s.reacoes; })).filter(function (r) { return r.tipo === 'pes'; });
        const recuou = pes.filter(function (r) { return r.reacao === 'recuou'; }).length;
        const indice = media(pes.map(indicePes));
        return ['Índice aos pés', numero(indice) ? Math.round(indice) + '/100' : '–',
                pes.length ? 'recuaram em ' + recuou + ' de ' + pes.length + ' vezes' : 'nenhuma ida aos pés'];
      })()
    ];
    $('#indicadores').replaceChildren.apply($('#indicadores'), blocos.map(function (b) {
      return el('div', { classe: 'adm-indicador' },
        el('span', { classe: 'adm-indicador__rotulo', texto: b[0] }),
        el('strong', { classe: 'adm-indicador__valor', texto: String(b[1]) }),
        el('span', { classe: 'adm-indicador__nota', texto: b[2] }));
    }));
  }

  /* ---------------------------------------------------------
     8. GRÁFICOS (SVG desenhado à mão; sem biblioteca)

     Cada cartão tem título, o n, o gráfico, dica ao passar o
     mouse ou focar uma barra, e a mesma informação em tabela
     ("Ver tabela"), para não depender de cor nem de mouse.
     --------------------------------------------------------- */
  const dica = $('#dica');
  function mostrarDica(evento, linhas) {
    dica.replaceChildren.apply(dica, linhas.map(function (l, i) {
      return el(i === 0 ? 'strong' : 'span', { texto: l });
    }));
    dica.hidden = false;
    const r = evento.target.getBoundingClientRect();
    const x = evento.clientX || (r.left + r.width / 2);
    const y = evento.clientY || r.top;
    dica.style.left = Math.min(window.innerWidth - dica.offsetWidth - 8, Math.max(8, x + 12)) + 'px';
    dica.style.top = Math.max(8, y - dica.offsetHeight - 12) + 'px';
  }
  function esconderDica() { dica.hidden = true; }
  window.addEventListener('scroll', esconderDica, { passive: true });

  /* Barras verticais por nível. series: [{ nome, cor, valores: [v1..v5], dicas: [[...], ...] }] */
  function barrasPorNivel(series, opcoes) {
    const W = 520, H = 230, mE = 40, mD = 8, mT = 14, mB = 34;
    const larguraUtil = W - mE - mD, alturaUtil = H - mT - mB;
    const todos = [].concat.apply([], series.map(function (s) { return s.valores; })).filter(numero);
    const maximo = opcoes.maximo || Math.max(1, Math.max.apply(null, todos.length ? todos : [1]) * 1.15);
    const raiz = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'adm-svg', role: 'img', 'aria-label': opcoes.titulo });
    const y = function (v) { return mT + alturaUtil - (v / maximo) * alturaUtil; };

    /* grade recessiva: 4 linhas */
    for (let i = 0; i <= 4; i++) {
      const v = maximo * i / 4;
      raiz.append(svg('line', { x1: mE, x2: W - mD, y1: y(v), y2: y(v), class: 'adm-svg__grade' }));
      raiz.append(svg('text', { x: mE - 6, y: y(v) + 4, class: 'adm-svg__eixo', 'text-anchor': 'end',
        texto: opcoes.eixo ? opcoes.eixo(v) : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) }));
    }
    const grupos = NIVEIS.length;
    const larguraGrupo = larguraUtil / grupos;
    const larguraBarra = Math.min(34, (larguraGrupo - 14) / series.length - 2);
    NIVEIS.forEach(function (nivel, g) {
      const centro = mE + larguraGrupo * (g + 0.5);
      raiz.append(svg('text', { x: centro, y: H - 12, class: 'adm-svg__eixo', 'text-anchor': 'middle', texto: 'Nível ' + nivel.numero }));
      series.forEach(function (serie, i) {
        const v = serie.valores[g];
        if (!numero(v)) { return; }
        const x = centro - (series.length * (larguraBarra + 2)) / 2 + i * (larguraBarra + 2) + 1;
        const altura = Math.max(1, mT + alturaUtil - y(v));
        const r = Math.min(4, larguraBarra / 2, altura);
        /* barra com o topo arredondado e a base reta, presa ao eixo */
        const topo = y(v), base = mT + alturaUtil;
        const d = 'M' + x + ',' + base + 'V' + (topo + r) + 'Q' + x + ',' + topo + ' ' + (x + r) + ',' + topo
          + 'H' + (x + larguraBarra - r) + 'Q' + (x + larguraBarra) + ',' + topo + ' ' + (x + larguraBarra) + ',' + (topo + r)
          + 'V' + base + 'Z';
        const barra = svg('path', { d: d, fill: serie.cor, class: 'adm-svg__barra', tabindex: '0' });
        const linhas = (serie.dicas && serie.dicas[g]) || [opcoes.formato(v), serie.nome + ' · Nível ' + nivel.numero];
        barra.addEventListener('pointermove', function (e) { mostrarDica(e, linhas); });
        barra.addEventListener('focus', function (e) { mostrarDica(e, linhas); });
        barra.addEventListener('pointerleave', esconderDica);
        barra.addEventListener('blur', esconderDica);
        raiz.append(barra);
        if (series.length === 1) {   // rótulo direto: poucas barras, uma série
          raiz.append(svg('text', { x: x + larguraBarra / 2, y: topo - 5, class: 'adm-svg__valor', 'text-anchor': 'middle', texto: opcoes.formato(v) }));
        }
      });
    });
    return raiz;
  }

  /* Barras horizontais (uma por categoria). */
  function barrasHorizontais(itens, opcoes) {
    const alturaLinha = 30, W = 520, mE = opcoes.margemEsquerda || 200, mD = 44;
    const H = itens.length * alturaLinha + 8;
    const raiz = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'adm-svg', role: 'img', 'aria-label': opcoes.titulo });
    itens.forEach(function (item, i) {
      const yTopo = 4 + i * alturaLinha;
      raiz.append(svg('text', { x: mE - 8, y: yTopo + 19, class: 'adm-svg__rotulo', 'text-anchor': 'end', texto: item.rotulo }));
      raiz.append(svg('rect', { x: mE, y: yTopo + 6, width: W - mE - mD, height: 18, rx: 4, class: 'adm-svg__trilho' }));
      if (!numero(item.valor)) {
        raiz.append(svg('text', { x: mE + 6, y: yTopo + 19, class: 'adm-svg__eixo', texto: 'sem dados' }));
        return;
      }
      const largura = Math.max(2, (item.valor / opcoes.maximo) * (W - mE - mD));
      const barra = svg('rect', { x: mE, y: yTopo + 6, width: largura, height: 18, rx: 4, fill: item.cor || COR_SERIE, class: 'adm-svg__barra', tabindex: '0' });
      const linhas = [opcoes.formato(item.valor), item.rotulo + (item.nota ? ' · ' + item.nota : '')];
      barra.addEventListener('pointermove', function (e) { mostrarDica(e, linhas); });
      barra.addEventListener('focus', function (e) { mostrarDica(e, linhas); });
      barra.addEventListener('pointerleave', esconderDica);
      barra.addEventListener('blur', esconderDica);
      raiz.append(barra);
      raiz.append(svg('text', { x: mE + largura + 6, y: yTopo + 19, class: 'adm-svg__valor', texto: opcoes.formato(item.valor) }));
    });
    return raiz;
  }

  function cartaoDeGrafico(titulo, subtitulo, grafico, legenda, tabela) {
    return el('figure', { classe: 'adm-cartao adm-grafico' },
      el('figcaption', null,
        el('h3', { classe: 'adm-grafico__titulo', texto: titulo }),
        el('p', { classe: 'adm-grafico__sub', texto: subtitulo })),
      legenda,
      grafico,
      el('details', { classe: 'adm-grafico__tabela' },
        el('summary', { texto: 'Ver tabela' }),
        tabela));
  }

  function tabelaSimples(cabecalho, linhas) {
    return el('table', { classe: 'adm-tabela adm-tabela--densa' },
      el('thead', null, el('tr', null, cabecalho.map(function (c) { return el('th', { texto: c }); }))),
      el('tbody', null, linhas.map(function (l) {
        return el('tr', null, l.map(function (c) { return el('td', { texto: String(c) }); }));
      })));
  }

  function legendaDeAnimais(ids) {
    return el('ul', { classe: 'adm-legenda' }, ids.map(function (id) {
      return el('li', null, el('span', { classe: 'adm-legenda__marca', style: 'background:' + COR_ANIMAL[id] }), nomeAnimal(id));
    }));
  }

  function vazio(texto) { return el('p', { classe: 'adm-vazio', texto: texto || 'Ainda não há dados neste recorte.' }); }

  function desenharGraficos() {
    const sessoes = sessoesFiltradas();
    const participantes = participantesFiltrados();
    const porNivel = function (lista, n) { return lista.filter(function (s) { return s.nivel === n; }); };
    const cartoes = [];

    /* 8.1 quantas pessoas chegaram a cada nível (iniciaram) e quantas concluíram */
    {
      const iniciaram = NIVEIS.map(function (n) {
        return new Set(porNivel(sessoes, n.numero).map(function (s) { return s.participante && s.participante.linha.id; }).filter(Boolean)).size;
      });
      const concluiram = NIVEIS.map(function (n) {
        return new Set(porNivel(sessoes, n.numero).filter(function (s) { return s.concluida; })
          .map(function (s) { return s.participante && s.participante.linha.id; }).filter(Boolean)).size;
      });
      const grafico = sessoes.length ? barrasPorNivel([{
        nome: 'Participantes', cor: COR_SERIE, valores: iniciaram,
        dicas: iniciaram.map(function (v, i) { return [v + (v === 1 ? ' participante' : ' participantes'), 'Nível ' + (i + 1) + ' · ' + concluiram[i] + ' concluíram'] ; })
      }], { titulo: 'Participantes por nível', formato: function (v) { return String(v); },
            maximo: Math.max(4, Math.ceil((Math.max.apply(null, iniciaram) + 1) / 4) * 4) }) : vazio();   // múltiplo de 4: o eixo fica em números inteiros
      cartoes.push(cartaoDeGrafico('Participantes que chegaram a cada nível',
        'Pessoas distintas com ao menos uma sessão no nível', grafico, null,
        tabelaSimples(['Nível', 'Iniciaram', 'Concluíram'], NIVEIS.map(function (n, i) { return [n.numero + ' · ' + n.nome, iniciaram[i], concluiram[i]]; }))));
    }

    /* 8.2 distância mínima média por nível, por animal */
    {
      const animais = ANIMAIS.map(function (a) { return a.id; }).filter(function (id) {
        return sessoes.some(function (s) { return s.animal === id && numero(s.m.distancia_minima); });
      });
      const series = animais.map(function (id) {
        const valores = [], dicas = [];
        NIVEIS.forEach(function (n) {
          const lista = porNivel(sessoes, n.numero).filter(function (s) { return s.animal === id; });
          const v = media(lista.map(function (s) { return s.m.distancia_minima; }));
          const dn = media(lista.map(function (s) { return s.m.distancia_nivel; }));
          valores.push(v);
          dicas.push([fmt(v, 2, 'm'), nomeAnimal(id) + ' · Nível ' + n.numero, 'distância do nível: ' + fmt(dn, 2, 'm'), 'n = ' + lista.length + ' sessões']);
        });
        return { nome: nomeAnimal(id), cor: COR_ANIMAL[id], valores: valores, dicas: dicas };
      });
      const linhas = [];
      series.forEach(function (s) { s.valores.forEach(function (v, i) { if (numero(v)) { linhas.push([s.nome, i + 1, fmt(v, 2), s.dicas[i][2].replace('distância do nível: ', '')]); } }); });
      cartoes.push(cartaoDeGrafico('Distância mínima média',
        'O mais perto que a pessoa chegou de um animal visível (m), por nível e animal',
        series.length ? barrasPorNivel(series, { titulo: 'Distância mínima média por nível', formato: function (v) { return fmt(v, 2, 'm'); } }) : vazio(),
        series.length > 1 ? legendaDeAnimais(animais) : null,
        tabelaSimples(['Animal', 'Nível', 'Distância mínima média (m)', 'Distância do nível (m)'], linhas)));
    }

    /* 8.3 tempo exposto médio por nível */
    {
      const valores = NIVEIS.map(function (n) { return media(porNivel(sessoes, n.numero).map(function (s) { return s.m.tempo_exposto; })); });
      const ns = NIVEIS.map(function (n) { return porNivel(sessoes, n.numero).filter(function (s) { return numero(s.m.tempo_exposto); }).length; });
      cartoes.push(cartaoDeGrafico('Tempo de exposição médio',
        'Tempo com algum animal visível, por sessão (min:s)',
        valores.some(numero) ? barrasPorNivel([{ nome: 'Tempo exposto', cor: COR_SERIE, valores: valores,
          dicas: valores.map(function (v, i) { return [duracao(v), 'Nível ' + (i + 1) + ' · média de ' + ns[i] + ' sessões']; }) }],
          { titulo: 'Tempo de exposição médio por nível', formato: function (v) { return duracao(v); }, eixo: duracao }) : vazio(),
        null,
        tabelaSimples(['Nível', 'Sessões', 'Tempo médio (min:s)'], NIVEIS.map(function (n, i) { return [n.numero, ns[i], duracao(valores[i])]; }))));
    }

    /* 8.4 desconforto máximo relatado por nível */
    {
      const listas = NIVEIS.map(function (n) { return porNivel(sessoes, n.numero).map(function (s) { return s.m.desconforto_maximo; }).filter(numero); });
      const valores = listas.map(media);
      cartoes.push(cartaoDeGrafico('Desconforto relatado',
        'Média do maior autorrelato (0 a 10) nas sessões em que houve relato',
        valores.some(numero) ? barrasPorNivel([{ nome: 'Desconforto', cor: COR_SERIE, valores: valores,
          dicas: valores.map(function (v, i) { return [fmt(v, 1) + ' de 10', 'Nível ' + (i + 1) + ' · ' + listas[i].length + ' sessões com relato']; }) }],
          { titulo: 'Desconforto máximo médio por nível', formato: function (v) { return fmt(v, 1); }, maximo: 10 }) : vazio('Nenhum relato de desconforto neste recorte.'),
        null,
        tabelaSimples(['Nível', 'Sessões com relato', 'Média do máximo (0 a 10)'], NIVEIS.map(function (n, i) { return [n.numero, listas[i].length, fmt(valores[i], 1)]; }))));
    }

    /* 8.5 medo declarado por animal */
    {
      const itens = ANIMAIS.map(function (a) {
        const notas = participantes.map(function (p) { return p.medo[a.id]; }).filter(numero);
        return { rotulo: a.nome, valor: media(notas), cor: COR_ANIMAL[a.id], nota: notas.length + ' respostas' };
      });
      cartoes.push(cartaoDeGrafico('Medo declarado no cadastro',
        'Média da nota de 0 a 5, por animal (questionário de rastreio, parte 1)',
        itens.some(function (i) { return numero(i.valor); }) ? barrasHorizontais(itens, { titulo: 'Medo declarado por animal', maximo: 5, margemEsquerda: 90, formato: function (v) { return fmt(v, 1); } }) : vazio(),
        null,
        tabelaSimples(['Animal', 'Respostas', 'Média (0 a 5)'], itens.map(function (i) { return [i.rotulo, i.nota.split(' ')[0], fmt(i.valor, 1)]; }))));
    }

    /* 8.6 questionário final */
    {
      const comFinal = participantes.filter(function (p) { return p.final && p.final.respostas; });
      const itens = QUESTIONARIO_FINAL.map(function (q) {
        const notas = comFinal.map(function (p) { return Number(p.final.respostas[q.id]); }).filter(numero);
        return { rotulo: q.texto.replace(/\?$/, '').replace(/^O quanto /, '').replace(/^(.)/, function (c) { return c.toUpperCase(); }),
                 valor: media(notas), nota: notas.length + ' respostas' + (q.inverso ? ' · nota alta = mais desconforto' : '') };
      });
      cartoes.push(cartaoDeGrafico('Questionário final',
        'Média de cada pergunta (0 a 10) · ' + comFinal.length + ' questionários',
        comFinal.length ? barrasHorizontais(itens, { titulo: 'Questionário final', maximo: 10, margemEsquerda: 300, formato: function (v) { return fmt(v, 1); } }) : vazio('Nenhum questionário final neste recorte.'),
        null,
        tabelaSimples(['Pergunta', 'Respostas', 'Média (0 a 10)'], QUESTIONARIO_FINAL.map(function (q, i) { return [q.texto, itens[i].nota.split(' ')[0], fmt(itens[i].valor, 1)]; }))));
    }

    /* 8.7 reações nos momentos-chave: barras 100% por tipo */
    {
      const todas = [].concat.apply([], sessoes.map(function (s) { return s.reacoes; }));
      const linhas = TIPOS_DE_REACAO.map(function (t) {
        const l = todas.filter(function (r) { return r.tipo === t.id; });
        const conta = function (k) { return l.filter(function (r) { return r.reacao === k; }).length; };
        const recuaram = l.filter(function (r) { return r.reacao === 'recuou'; });
        return { tipo: t, n: l.length, recuou: conta('recuou'), desviou: conta('desviou'), permaneceu: conta('permaneceu'),
                 recuo: media(l.map(function (r) { return r.recuo_m; })),
                 latencia: media(recuaram.map(function (r) { return r.latencia_recuo_s; })),
                 olhando: media(l.map(function (r) { return r.olhando; })),
                 sobressaltos: l.filter(function (r) { return r.sobressalto; }).length };
      }).filter(function (x) { return x.n > 0; });
      cartoes.push(cartaoDeGrafico('Reação nos momentos-chave',
        'O que a pessoa fez quando o animal veio até ela. Recuar e sobressaltar dependem do dispositivo: compare dentro do mesmo (filtro acima).',
        linhas.length ? barrasEmpilhadas(linhas) : vazio('Nenhuma reação registrada neste recorte.'),
        legendaSimples(['recuou', 'desviou', 'permaneceu'].map(function (k) { return { nome: NOME_DA_REACAO[k], cor: COR_DA_REACAO[k] }; })),
        tabelaSimples(['Momento', 'Vezes', 'Recuou', 'Desviou o olhar', 'Permaneceu', 'Recuo médio (m)', 'Latência do recuo (s)', 'Olhando (média)', 'Sobressaltos'],
          linhas.map(function (x) { return [x.tipo.nome, x.n, x.recuou, x.desviou, x.permaneceu, fmt(x.recuo, 2), fmt(x.latencia, 2),
            numero(x.olhando) ? Math.round(x.olhando * 100) + '%' : '–', x.sobressaltos]; }))));
    }

    /* 8.8 por faixa etária */
    {
      const grupos = porFaixa(participantes, sessoes);
      cartoes.push(cartaoDeGrafico('Por faixa etária',
        'Maior nível concluído (média) por faixa; a tabela traz as demais medidas. Grupos pequenos pedem cautela.',
        grupos.some(function (g) { return g.n > 0; }) ? barrasHorizontais(grupos.filter(function (g) { return g.n > 0; }).map(function (g) {
          return { rotulo: g.faixa.nome + ' (n=' + g.n + ')', valor: g.maiorNivel, nota: g.n + ' participantes' };
        }), { titulo: 'Maior nível concluído por faixa etária', maximo: 5, margemEsquerda: 170, formato: function (v) { return fmt(v, 1); } })
          : vazio(),
        null,
        tabelaSimples(['Faixa', 'Participantes', 'Medo do animal (0–5)', 'Maior nível concluído', 'Dist. mínima (m)', 'Tempo exposto/nível', 'Recuos/nível', 'De costas', 'Recuou com animal aos pés', 'Índice aos pés', 'Desconforto máx.'],
          grupos.map(function (g) { return [g.faixa.nome, g.n, fmt(g.medo, 1), fmt(g.maiorNivel, 1), fmt(g.distMin, 2), duracao(g.exposto),
            fmt(g.recuos, 1), numero(g.costas) ? Math.round(g.costas * 100) + '%' : '–', g.pesN ? Math.round(100 * g.pesRecuou / g.pesN) + '% de ' + g.pesN : '–',
            numero(g.pesIndice) ? Math.round(g.pesIndice) + '/100' : '–', fmt(g.desconforto, 1)]; }))));
    }

    /* 8.9 por dispositivo: onde agitação e recuo têm sentidos diferentes */
    {
      const grupos = DISPOSITIVOS.map(function (d) {
        const ss = sessoes.filter(function (s) { return s.dispositivo === d.id; });
        const pes = [].concat.apply([], ss.map(function (s) { return s.reacoes; })).filter(function (r) { return r.tipo === 'pes'; });
        return { d: d, n: ss.length, ss: ss, pes: pes };
      }).filter(function (g) { return g.n > 0; });
      cartoes.push(cartaoDeGrafico('Por dispositivo',
        'No computador a cabeça gira pelo mouse e recuar é apertar uma tecla; no celular e no VR Box o giro é o da cabeça e recuar é usar o controle; nos óculos, recuar é dar um passo.',
        grupos.length ? barrasHorizontais(grupos.map(function (g) {
          return { rotulo: g.d.nome, valor: g.n, nota: g.n + ' sessões' };
        }), { titulo: 'Sessões por dispositivo', margemEsquerda: 130, formato: function (v) { return String(v); } }) : vazio(),
        null,
        tabelaSimples(['Dispositivo', 'Sessões', 'Agitação (°/s)', 'Recuos/nível', 'Dist. mínima (m)', 'Tempo olhando', 'Recuou com animal aos pés', 'Índice aos pés', 'Sobressaltos'],
          grupos.map(function (g) {
            const ind = media(g.pes.map(indicePes));
            const todas = [].concat.apply([], g.ss.map(function (s) { return s.reacoes; }));
            return [g.d.nome, g.n, fmt(media(g.ss.map(function (s) { return s.m.agitacao_media; })), 1),
              fmt(media(g.ss.map(function (s) { return s.m.recuos; })), 1),
              fmt(media(g.ss.map(function (s) { return s.m.distancia_minima; })), 2),
              (function (v) { return numero(v) ? Math.round(v * 100) + '%' : '–'; })(media(g.ss.map(function (s) { return s.m.tempo_olhando; }))),
              g.pes.length ? Math.round(100 * g.pes.filter(function (r) { return r.reacao === 'recuou'; }).length / g.pes.length) + '% de ' + g.pes.length : '–',
              numero(ind) ? Math.round(ind) + '/100' : '–',
              todas.filter(function (r) { return r.sobressalto; }).length];
          }))));
    }

    $('#graficos').replaceChildren.apply($('#graficos'), cartoes);
  }

  /* As medidas agregadas por faixa etária (gráfico, tabela e JSON). */
  function porFaixa(participantes, sessoes) {
    return FAIXAS.concat([SEM_IDADE]).map(function (f) {
      const ps = participantes.filter(function (p) { return p.faixa.id === f.id; });
      const ids = new Set(ps.map(function (p) { return p.linha.id; }));
      const ss = sessoes.filter(function (s) { return s.participante && ids.has(s.participante.linha.id); });
      const reacoesPes = [].concat.apply([], ss.map(function (s) { return s.reacoes; })).filter(function (r) { return r.tipo === 'pes'; });
      return {
        faixa: f, n: ps.length,
        idadeMedia: media(ps.map(function (p) { return p.idade; })),
        medo: media(ss.map(function (s) { return s.participante.medo[s.animal]; }).filter(numero)),
        maiorNivel: media(ps.map(function (p) {
          const c = p.sessoes.filter(function (s) { return s.concluida; }).map(function (s) { return s.nivel; });
          return p.sessoes.length ? (c.length ? Math.max.apply(null, c) : 0) : null;
        })),
        distMin: media(ss.map(function (s) { return s.m.distancia_minima; })),
        exposto: media(ss.map(function (s) { return s.m.tempo_exposto; })),
        recuos: media(ss.map(function (s) { return s.m.recuos; })),
        costas: media(ss.map(function (s) { return s.extra && s.extra.tempo_de_costas; })),
        pesN: reacoesPes.length,
        pesRecuou: reacoesPes.filter(function (r) { return r.reacao === 'recuou'; }).length,
        pesIndice: media(reacoesPes.map(indicePes)),
        desconforto: media(ss.map(function (s) { return s.m.desconforto_maximo; })),
        final: media(ps.map(function (p) {
          const r = p.final && p.final.respostas;
          return r ? media(QUESTIONARIO_FINAL.filter(function (q) { return !q.inverso; }).map(function (q) { return Number(r[q.id]); })) : null;
        }))
      };
    });
  }

  /* barras 100% empilhadas, uma por momento-chave */
  function barrasEmpilhadas(linhas) {
    const alturaLinha = 46, W = 520, mE = 190, mD = 8;
    const H = linhas.length * alturaLinha + 6;
    const raiz = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'adm-svg', role: 'img', 'aria-label': 'Reações por momento-chave' });
    linhas.forEach(function (x, i) {
      const y = 4 + i * alturaLinha;
      raiz.append(svg('text', { x: mE - 8, y: y + 18, class: 'adm-svg__rotulo', 'text-anchor': 'end', texto: x.tipo.nome }));
      raiz.append(svg('text', { x: mE - 8, y: y + 34, class: 'adm-svg__eixo', 'text-anchor': 'end', texto: x.n + (x.n === 1 ? ' vez' : ' vezes') }));
      let pos = mE;
      ['recuou', 'desviou', 'permaneceu'].forEach(function (k) {
        if (!x[k]) { return; }
        const largura = (W - mE - mD) * x[k] / x.n;
        const parte = svg('rect', { x: pos + 1, y: y + 6, width: Math.max(1, largura - 2), height: 26, rx: 4, fill: COR_DA_REACAO[k], class: 'adm-svg__barra', tabindex: '0' });
        const linhasDica = [Math.round(100 * x[k] / x.n) + '% ' + NOME_DA_REACAO[k], x.tipo.nome + ' · ' + x[k] + ' de ' + x.n];
        parte.addEventListener('pointermove', function (e) { mostrarDica(e, linhasDica); });
        parte.addEventListener('focus', function (e) { mostrarDica(e, linhasDica); });
        parte.addEventListener('pointerleave', esconderDica);
        parte.addEventListener('blur', esconderDica);
        raiz.append(parte);
        if (largura > 44) {
          raiz.append(svg('text', { x: pos + largura / 2, y: y + 24, class: 'adm-svg__valor adm-svg__valor--sobre', 'text-anchor': 'middle', texto: Math.round(100 * x[k] / x.n) + '%' }));
        }
        pos += largura;
      });
    });
    return raiz;
  }

  function legendaSimples(itens) {
    return el('ul', { classe: 'adm-legenda' }, itens.map(function (i) {
      return el('li', null, el('span', { classe: 'adm-legenda__marca', style: 'background:' + i.cor }), i.nome);
    }));
  }

  /* ---------------------------------------------------------
     9. PARTICIPANTES E ETAPAS
     --------------------------------------------------------- */
  /* situação de um nível para um participante: feita, parcial ou nada */
  function situacaoDoNivel(p, nivel, animal) {
    const lista = p.sessoes.filter(function (s) { return s.nivel === nivel && (!animal || s.animal === animal); });
    if (lista.some(function (s) { return s.concluida; })) { return 'feita'; }
    return lista.length ? 'parcial' : '';
  }
  function marcaDeEtapa(situacao, titulo) {
    return el('span', { classe: 'adm-etapa' + (situacao ? ' adm-etapa--' + situacao : ''), title: titulo,
                        texto: situacao === 'feita' ? '✓' : situacao === 'parcial' ? '…' : '–' });
  }

  function desenharEtapas() {
    const tabela = $('#tabelaEtapas');
    const participantes = participantesFiltrados();
    const cab = el('thead', null, el('tr', null,
      el('th', { texto: 'Participante' }), el('th', { texto: 'Cadastro' }), el('th', { texto: 'Rastreio' }),
      el('th', { texto: 'Animal' }),
      NIVEIS.map(function (n) { return el('th', { classe: 'adm-centro', texto: 'N' + n.numero, title: n.nome }); }),
      el('th', { classe: 'adm-centro', texto: 'Quest. final' }), el('th', { texto: 'Última atividade' })));
    const corpo = el('tbody');
    participantes.forEach(function (p) {
      const animais = Array.from(new Set(p.sessoes.map(function (s) { return s.animal; }))).filter(Boolean);
      const linhasDoParticipante = animais.length ? animais : [null];
      const ultima = [p.linha.criado_em, p.final && p.final.criado_em].concat(p.sessoes.map(function (s) { return s.fim || s.inicio; }))
        .filter(Boolean).sort().pop();
      linhasDoParticipante.forEach(function (animal, i) {
        const linha = el('tr', { classe: 'adm-linha-clicavel', tabindex: '0', 'aria-label': 'Ver detalhes de ' + p.codigo,
          onclick: function () { abrirDetalhe(p); },
          onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirDetalhe(p); } } },
          el('td', null, i === 0 ? el('strong', { texto: p.codigo }) : ''),
          el('td', null, i === 0 ? marcaDeEtapa(p.linha.consentimento_em || p.linha.criado_em ? 'feita' : '', dataHora(p.linha.criado_em)) : ''),
          el('td', null, i === 0 ? marcaDeEtapa(p.rastreio ? 'feita' : '', p.rastreio ? 'animal-alvo: ' + nomeAnimal(p.rastreio.animal_alvo) : 'não respondido') : ''),
          el('td', { texto: animal ? nomeAnimal(animal) : '–' }),
          NIVEIS.map(function (n) {
            const s = animal ? situacaoDoNivel(p, n.numero, animal) : '';
            return el('td', { classe: 'adm-centro' }, marcaDeEtapa(s, 'Nível ' + n.numero + ': ' + (s === 'feita' ? 'concluído' : s === 'parcial' ? 'iniciado' : 'não realizado')));
          }),
          el('td', { classe: 'adm-centro' }, i === 0 ? marcaDeEtapa(p.final ? 'feita' : '', p.final ? dataHora(p.final.criado_em) : 'não respondido') : ''),
          el('td', { texto: i === 0 ? dataHora(ultima) : '' }));
        corpo.append(linha);
      });
    });
    tabela.replaceChildren(cab, corpo);
    if (!participantes.length) {
      corpo.append(el('tr', null, el('td', { colspan: String(6 + NIVEIS.length), classe: 'adm-vazio', texto: 'Nenhum participante neste recorte.' })));
    }
  }

  /* ---------------------------------------------------------
     10. HISTÓRICO DE SESSÕES
     --------------------------------------------------------- */
  let limiteHistorico = LINHAS_HISTORICO;
  const COLUNAS_HISTORICO = [
    ['Início', function (s) { return dataHora(s.inicio); }],
    ['Participante', function (s) { return s.participante ? s.participante.codigo : '–'; }],
    ['Animal', function (s) { return nomeAnimal(s.animal); }],
    ['Nível', function (s) { return s.nivel || '–'; }],
    ['Dispositivo', function (s) { return s.dispositivo ? nomeDispositivo(s.dispositivo) : '–'; }],
    ['Duração', function (s) { return duracao(s.m.duracao); }],
    ['Exposto', function (s) { return duracao(s.m.tempo_exposto); }],
    ['Dist. mín.', function (s) { return fmt(s.m.distancia_minima, 2, 'm'); }],
    ['Dist. média', function (s) { return fmt(s.m.distancia_media, 2, 'm'); }],
    ['Dist. do nível', function (s) { return fmt(s.m.distancia_nivel, 2, 'm'); }],
    ['Recuos', function (s) { return numero(s.m.recuos) ? s.m.recuos : '–'; }],
    ['Olhando', function (s) { return numero(s.m.tempo_olhando) ? Math.round(s.m.tempo_olhando * 100) + '%' : '–'; }],
    ['Desconf. máx.', function (s) { return numero(s.m.desconforto_maximo) ? s.m.desconforto_maximo + '/10' : '–'; }],
    ['Toques', function (s) { return numero(s.m.toques) ? s.m.toques : '–'; }],
    ['Δ desconforto', function (s) {
      const v = s.extra && s.extra.desconforto_variacao;
      return numero(v) ? (v > 0 ? 'caiu ' + v : v < 0 ? 'subiu ' + (-v) : 'igual') : '–';
    }],
    ['De costas', function (s) { return s.extra && numero(s.extra.tempo_de_costas) ? Math.round(s.extra.tempo_de_costas * 100) + '%' : '–'; }],
    ['Aos pés', function (s) {
      const l = s.reacoes.filter(function (r) { return r.tipo === 'pes'; });
      return l.length ? l.filter(function (r) { return r.reacao === 'recuou'; }).length + '/' + l.length + ' recuou' : '–';
    }],
    ['Fim', function (s) { return s.temMetricas ? (ENCERRAMENTOS[s.m.encerramento] || s.m.encerramento || '–') : 'sem métricas'; }],
    ['Concluída', function (s) { return s.concluida ? 'sim' : 'não'; }]
  ];

  function desenharHistorico(reiniciar) {
    if (reiniciar) { limiteHistorico = LINHAS_HISTORICO; }
    const sessoes = sessoesFiltradas();
    $('#resumoHistorico').textContent = sessoes.length + (sessoes.length === 1 ? ' sessão' : ' sessões')
      + ' no recorte, da mais recente para a mais antiga. Cada sessão é uma passagem por um nível.';
    const cab = el('thead', null, el('tr', null, COLUNAS_HISTORICO.map(function (c) { return el('th', { texto: c[0] }); })));
    const corpo = el('tbody', null, sessoes.slice(0, limiteHistorico).map(function (s) {
      return el('tr', { classe: s.participante ? 'adm-linha-clicavel' : '', tabindex: s.participante ? '0' : null,
        onclick: s.participante ? function () { abrirDetalhe(s.participante); } : null,
        onkeydown: s.participante ? function (e) { if (e.key === 'Enter') { abrirDetalhe(s.participante); } } : null },
        COLUNAS_HISTORICO.map(function (c) { return el('td', { texto: String(c[1](s)) }); }));
    }));
    if (!sessoes.length) {
      corpo.append(el('tr', null, el('td', { colspan: String(COLUNAS_HISTORICO.length), classe: 'adm-vazio', texto: 'Nenhuma sessão neste recorte.' })));
    }
    $('#tabelaHistorico').replaceChildren(cab, corpo);
    $('#maisHistorico').hidden = sessoes.length <= limiteHistorico;
  }
  $('#maisHistorico').addEventListener('click', function () {
    limiteHistorico += LINHAS_HISTORICO;
    desenharHistorico(false);
  });

  /* ---------------------------------------------------------
     11. DETALHE DE UM PARTICIPANTE
     --------------------------------------------------------- */
  const detalhe = $('#detalhe');
  $('#fecharDetalhe').addEventListener('click', function () { detalhe.close(); });
  detalhe.addEventListener('click', function (e) { if (e.target === detalhe) { detalhe.close(); } });

  function par(rotulo, valor) {
    return [el('dt', { texto: rotulo }), el('dd', { texto: String(valor) })];
  }

  async function abrirDetalhe(p) {
    const l = p.linha;
    $('#detalheTitulo').textContent = 'Participante ' + p.codigo;
    const corpo = $('#detalheCorpo');

    /* perfil: o e-mail fica escondido até ser pedido */
    const email = el('span', { classe: 'adm-oculto', texto: 'oculto' });
    const botaoEmail = el('button', { classe: 'adm-botao adm-botao--fantasma adm-botao--mini', type: 'button', texto: 'mostrar',
      onclick: function () { email.textContent = l.email || '(não informado)'; email.classList.remove('adm-oculto'); botaoEmail.remove(); } });
    const idade = l.nascimento ? idadeEm(l.nascimento, l.consentimento_em || l.criado_em) : null;
    const perfil = el('section', { classe: 'adm-detalhe__bloco' },
      el('h3', { texto: 'Cadastro' }),
      el('dl', { classe: 'adm-pares' },
        par('Cadastrado em', dataHora(l.criado_em)),
        par('Consentimento', l.consentimento_em ? dataHora(l.consentimento_em) : '–'),
        par('Sexo', rotuloDeOpcao('sexo', l.sexo)),
        par('Idade', numero(idade) ? idade + ' anos (faixa ' + p.faixa.nome + ')' : '–'),
        par('Curso', rotuloDeOpcao('curso', l.curso)),
        par('Já usou óculos de RV', rotuloDeOpcao('usouVR', l.usou_vr)),
        el('dt', { texto: 'E-mail' }), el('dd', null, email, ' ', botaoEmail)));

    /* medo declarado e rastreio */
    const medo = el('section', { classe: 'adm-detalhe__bloco' },
      el('h3', { texto: 'Questionário de rastreio' }),
      barrasHorizontais(ANIMAIS.map(function (a) {
        return { rotulo: a.nome, valor: p.medo[a.id], cor: COR_ANIMAL[a.id] };
      }), { titulo: 'Medo declarado', maximo: 5, margemEsquerda: 90, formato: function (v) { return v + ' de 5'; } }),
      p.rastreio ? el('dl', { classe: 'adm-pares' },
        par('Animal-alvo', nomeAnimal(p.rastreio.animal_alvo) + (p.rastreio.alvo_por_empate ? ' (escolhido no empate)' : '')),
        par('Atenção e bloqueio cognitivo', (p.rastreio.atencao ?? '–') + ' de 12'),
        par('Autorregulação', (p.rastreio.autorregulacao ?? '–') + ' de 12'),
        par('Esquiva e adaptação', (p.rastreio.esquiva ?? '–') + ' de 16'),
        par('Total', (p.rastreio.total ?? '–') + ' de 40'),
        par('Experiência marcante com animais', p.rastreio.trauma === true ? 'sim' + (p.rastreio.trauma_qual ? ': ' + p.rastreio.trauma_qual : '') : p.rastreio.trauma === false ? 'não' : '–'))
        : el('p', { classe: 'adm-texto-suave', texto: 'Parte 2 do rastreio não respondida.' }));

    /* a experiência, por animal */
    const animais = Array.from(new Set(p.sessoes.map(function (s) { return s.animal; }))).filter(Boolean);
    const experiencia = el('section', { classe: 'adm-detalhe__bloco' }, el('h3', { texto: 'Experiência' }));
    if (!animais.length) { experiencia.append(el('p', { classe: 'adm-texto-suave', texto: 'Ainda não fez nenhum nível.' })); }
    animais.forEach(function (animal) {
      const sessoes = p.sessoes.filter(function (s) { return s.animal === animal; })
        .sort(function (a, b) { return String(a.inicio).localeCompare(String(b.inicio)); });
      experiencia.append(el('h4', { texto: nomeAnimal(animal) }));
      experiencia.append(el('div', { classe: 'adm-tabela-rolagem' }, tabelaSimples(
        COLUNAS_HISTORICO.filter(function (c) { return !/Participante|Animal/.test(c[0]); }).map(function (c) { return c[0]; }),
        sessoes.map(function (s) { return COLUNAS_HISTORICO.filter(function (c) { return !/Participante|Animal/.test(c[0]); }).map(function (c) { return c[1](s); }); }))));

      /* as mesmas frases da tela de resultados, com os dados do banco */
      const historico = sessoes.filter(function (s) { return s.temMetricas; })
        .map(function (s) { return { animal: s.animal, inicio: s.inicio, metricas: Object.assign({ nivel: s.nivel, concluida: s.concluida }, s.m) }; });
      if (historico.length) {
        try {
          const r = montarResultados({ medo: p.medo, rastreio: p.rastreio }, historico, animal);
          experiencia.append(el('div', { classe: 'adm-frases' },
            el('p', { classe: 'adm-rotulo', texto: 'Leitura descritiva (mesmas regras da tela de resultados; não é diagnóstico)' }),
            el('ul', null, r.frases.map(function (f) { return el('li', { texto: String(f).replace(/<[^>]*>/g, '') }); }))));
        } catch (erro) { /* sem frases, a tabela basta */ }
      }
    });

    /* reações nos momentos-chave, com uma leitura descritiva */
    const todasReacoes = [];
    p.sessoes.slice().sort(function (a, b) { return String(a.inicio).localeCompare(String(b.inicio)); }).forEach(function (s) {
      s.reacoes.forEach(function (r) { todasReacoes.push({ s: s, r: r }); });
    });
    const reacoes = el('section', { classe: 'adm-detalhe__bloco' }, el('h3', { texto: 'Reações nos momentos-chave' }));
    if (!todasReacoes.length) {
      reacoes.append(el('p', { classe: 'adm-texto-suave', texto: 'Nenhuma registrada (só existem nos Níveis 4 e 5 e na abertura de armários).' }));
    } else {
      const frases = [];
      TIPOS_DE_REACAO.forEach(function (t) {
        const l = todasReacoes.filter(function (x) { return x.r.tipo === t.id; }).map(function (x) { return x.r; });
        if (!l.length) { return; }
        const rec = l.filter(function (r) { return r.reacao === 'recuou'; });
        const des = l.filter(function (r) { return r.reacao === 'desviou'; }).length;
        let f = t.nome + ': ' + l.length + (l.length === 1 ? ' vez' : ' vezes') + '; recuou em ' + rec.length;
        if (rec.length) {
          f += ' (em média ' + fmt(media(rec.map(function (r) { return r.recuo_m; })), 2, 'm')
            + ', ' + fmt(media(rec.map(function (r) { return r.latencia_recuo_s; })), 1, 's') + ' depois)';
        }
        f += ', desviou o olhar em ' + des + ' e permaneceu em ' + l.filter(function (r) { return r.reacao === 'permaneceu'; }).length;
        const ind = media(l.map(indicePes));
        f += numero(ind) ? '; índice de permanência aos pés ' + Math.round(ind) + '/100' : '';
        const desc = media(l.map(function (r) { return r.desconforto; }));
        f += numero(desc) ? '; desconforto relatado nesses momentos ' + fmt(desc, 1) + '/10.' : '.';
        frases.push(f);
      });
      const encarado = p.sessoes.reduce(function (t, s) { t.percebeu += s.encarado.percebeu; t.desistiu += s.encarado.desistiu; return t; }, { percebeu: 0, desistiu: 0 });
      if (encarado.percebeu) {
        frases.push('Encarou um animal até ele perceber ' + encarado.percebeu + (encarado.percebeu === 1 ? ' vez' : ' vezes')
          + ' e desviou o olhar antes do bote em ' + encarado.desistiu + '.');
      }
      reacoes.append(el('div', { classe: 'adm-frases' },
        el('p', { classe: 'adm-rotulo', texto: 'Leitura descritiva das reações (não é diagnóstico)' }),
        el('ul', null, frases.map(function (f) { return el('li', { texto: f }); }))));
      reacoes.append(el('div', { classe: 'adm-tabela-rolagem' }, tabelaSimples(
        ['Animal', 'Nível', 'Momento', 'Reação', 'Recuo (m)', 'Latência (s)', 'Cabeça (m)', 'Abaixou (m)', 'Olhando', 'Sobressalto', 'Desconforto', 'Índice aos pés'],
        todasReacoes.map(function (x) {
          const r = x.r;
          return [nomeAnimal(x.s.animal), x.s.nivel, (TIPOS_DE_REACAO.find(function (t) { return t.id === r.tipo; }) || { nome: r.tipo }).nome,
            NOME_DA_REACAO[r.reacao] || r.reacao, fmt(r.recuo_m, 2), fmt(r.latencia_recuo_s, 2), fmt(r.deslocamento_m, 2), fmt(r.abaixou_m, 2),
            numero(r.olhando) ? Math.round(r.olhando * 100) + '%' : '–', r.sobressalto ? 'sim' : 'não', numero(r.desconforto) ? r.desconforto + '/10' : '–',
            numero(indicePes(r)) ? indicePes(r) + '/100' : '–'];
        }))));
    }

    /* relatos de desconforto, ao longo do tempo (lidos sob demanda) */
    const relatos = el('section', { classe: 'adm-detalhe__bloco' }, el('h3', { texto: 'Relatos de desconforto durante a experiência' }),
      el('p', { classe: 'adm-texto-suave', texto: 'Carregando…' }));

    /* questionário final */
    const final = el('section', { classe: 'adm-detalhe__bloco' }, el('h3', { texto: 'Questionário final' }));
    if (p.final && p.final.respostas) {
      const r = p.final.respostas;
      final.append(barrasHorizontais(QUESTIONARIO_FINAL.map(function (q) {
        return { rotulo: q.texto.replace(/\?$/, ''), valor: numero(Number(r[q.id])) && r[q.id] !== '' && r[q.id] !== null ? Number(r[q.id]) : null, nota: q.inverso ? 'nota alta = mais desconforto' : '' };
      }), { titulo: 'Questionário final', maximo: 10, margemEsquerda: 300, formato: function (v) { return v + ' de 10'; } }));
      PERGUNTAS_ABERTAS.forEach(function (q) {
        final.append(el('div', { classe: 'adm-aberta' }, el('p', { classe: 'adm-rotulo', texto: q.texto }),
          el('p', { texto: r[q.id] ? String(r[q.id]) : '(em branco)' })));
      });
    } else {
      final.append(el('p', { classe: 'adm-texto-suave', texto: 'Ainda não respondido.' }));
    }

    corpo.replaceChildren(perfil, medo, experiencia, reacoes, relatos, final);
    if (!detalhe.open) { detalhe.showModal(); }

    /* eventos: só desta pessoa, e só agora (podem ser muitos) */
    const ids = p.sessoes.map(function (s) { return s.id; });
    if (!ids.length) { relatos.lastChild.textContent = 'Sem sessões.'; return; }
    try {
      const eventos = [];
      for (let i = 0; i < ids.length; i += 40) {
        const lote = ids.slice(i, i + 40).join(',');
        eventos.push.apply(eventos, await lerTabela('eventos', 'select=sessao_id,tipo,dado,instante&sessao_id=in.(' + lote + ')&tipo=eq.desconforto-relatado'));
      }
      const porSessao = new Map(p.sessoes.map(function (s) { return [s.id, s]; }));
      const linhas = eventos.map(function (e) { return { s: porSessao.get(e.sessao_id), e: e }; })
        .filter(function (x) { return x.s; })
        .sort(function (a, b) { return String(a.s.inicio).localeCompare(String(b.s.inicio)) || (a.e.instante - b.e.instante); });
      relatos.lastChild.replaceWith(linhas.length
        ? tabelaSimples(['Animal', 'Nível', 'Momento no nível', 'Nota'], linhas.map(function (x) {
            return [nomeAnimal(x.s.animal), x.s.nivel, duracao((x.e.instante || 0) / 1000), (x.e.dado && x.e.dado.valor) + '/10'];
          }))
        : el('p', { classe: 'adm-texto-suave', texto: 'Nenhum relato.' }));
    } catch (erro) {
      relatos.lastChild.textContent = 'Não foi possível ler os eventos: ' + erro.message;
    }
  }

  /* ---------------------------------------------------------
     12. EXPORTAR (CSV para Excel / Planilhas em português)
     --------------------------------------------------------- */
  function celula(v) {
    if (v === null || v === undefined) { return ''; }
    if (typeof v === 'number') { return isFinite(v) ? String(v).replace('.', ',') : ''; }
    if (typeof v === 'boolean') { return v ? 'sim' : 'não'; }
    if (typeof v === 'object') { v = JSON.stringify(v); }
    const s = String(v);
    /* fórmula disfarçada (=, +, -, @) vira texto: proteção do Excel */
    const seguro = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? "'" + s : s;
    return /[";\n\r]/.test(seguro) ? '"' + seguro.replace(/"/g, '""') + '"' : seguro;
  }
  function baixarCSV(nome, cabecalho, linhas) {
    const texto = '﻿' + [cabecalho].concat(linhas).map(function (l) { return l.map(celula).join(';'); }).join('\r\n');
    const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
    const a = el('a', { href: url, download: nome });
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  const COLUNAS_METRICAS = ['duracao', 'tempo_exposto', 'distancia_nivel', 'distancia_minima', 'distancia_media',
    'aproximacao', 'afastamento', 'recuos', 'agitacao_media', 'tempo_olhando', 'deslocamento', 'aparicoes',
    'aparicoes_vistas', 'latencia_media', 'tocou', 'toques', 'desconforto', 'desconforto_maximo',
    'relatos_desconforto', 'som_ligado', 'encerramento'];

  function perfilEmColunas(p) {
    const l = p ? p.linha : {};
    const idade = l.nascimento ? idadeEm(l.nascimento, l.consentimento_em || l.criado_em) : null;
    return [p ? p.codigo : '', l.sexo, numero(idade) ? idade : null, l.curso, l.usou_vr];
  }

  const EXPORTACOES = [
    { nome: 'sessoes_e_metricas.csv', titulo: 'Sessões e métricas',
      texto: 'Uma linha por sessão (passagem por um nível), com o perfil do participante, o medo declarado do animal da sessão e todas as métricas gravadas.',
      gerar: function () {
        const cab = ['participante', 'sexo', 'idade', 'curso', 'usou_vr', 'animal', 'nivel', 'medo_declarado_do_animal',
          'animal_alvo', 'rastreio_total', 'dispositivo', 'inicio', 'fim', 'concluida'].concat(COLUNAS_METRICAS);
        const linhas = dados.sessoes.slice().reverse().map(function (s) {
          const p = s.participante;
          return perfilEmColunas(p).concat([s.animal, s.nivel, p ? p.medo[s.animal] : null,
            p && p.rastreio ? p.rastreio.animal_alvo : null, p && p.rastreio ? p.rastreio.total : null,
            s.dispositivo, s.inicio, s.fim, s.concluida], COLUNAS_METRICAS.map(function (c) { return s.m[c]; }));
        });
        baixarCSV(this.nome, cab, linhas);
      } },
    { nome: 'participantes.csv', titulo: 'Participantes',
      texto: 'Uma linha por participante: perfil (sem e-mail), medo declarado de cada animal, somas do rastreio, níveis feitos e respostas do questionário final.',
      gerar: function () {
        const cab = ['participante', 'sexo', 'idade', 'curso', 'usou_vr', 'cadastro']
          .concat(ANIMAIS.map(function (a) { return 'medo_' + a.id; }),
            ['animal_alvo', 'alvo_por_empate', 'atencao', 'autorregulacao', 'esquiva', 'rastreio_total', 'trauma', 'trauma_qual',
             'niveis_iniciados', 'niveis_concluidos', 'maior_nivel_concluido'],
            QUESTIONARIO_FINAL.map(function (q) { return 'final_' + q.id; }), PERGUNTAS_ABERTAS.map(function (q) { return 'final_' + q.id; }));
        const linhas = dados.participantes.map(function (p) {
          const r = p.rastreio || {};
          const fin = (p.final && p.final.respostas) || {};
          const concl = p.sessoes.filter(function (s) { return s.concluida; }).map(function (s) { return s.nivel; });
          return perfilEmColunas(p).concat([p.linha.criado_em],
            ANIMAIS.map(function (a) { return p.medo[a.id]; }),
            [r.animal_alvo, r.alvo_por_empate, r.atencao, r.autorregulacao, r.esquiva, r.total, r.trauma, r.trauma_qual,
             p.sessoes.length, concl.length, concl.length ? Math.max.apply(null, concl) : null],
            QUESTIONARIO_FINAL.map(function (q) { return fin[q.id] === '' ? null : Number(fin[q.id]); }),
            PERGUNTAS_ABERTAS.map(function (q) { return fin[q.id]; }));
        });
        baixarCSV(this.nome, cab, linhas);
      } },
    { nome: 'eventos.csv', titulo: 'Eventos',
      texto: 'Tudo o que aconteceu dentro das sessões (aparições, olhares, relatos, botes, toques, pausas…), com o instante em segundos desde o início do nível. Pode demorar com muitos dados.',
      gerar: async function (botao) {
        botao.disabled = true; botao.textContent = 'Lendo eventos…';
        try {
          const eventos = await lerTabela('eventos', 'select=sessao_id,tipo,dado,instante,criado_em');
          const porSessao = new Map(dados.sessoes.map(function (s) { return [s.id, s]; }));
          const linhas = eventos.map(function (e) {
            const s = porSessao.get(e.sessao_id) || {};
            return [s.participante ? s.participante.codigo : '', s.animal, s.nivel, e.sessao_id, e.tipo,
              numero(e.instante) ? e.instante / 1000 : null, e.dado, e.criado_em];
          }).sort(function (a, b) { return String(a[0]).localeCompare(String(b[0])) || String(a[3]).localeCompare(String(b[3])) || (a[5] - b[5]); });
          baixarCSV(this.nome, ['participante', 'animal', 'nivel', 'sessao_id', 'tipo', 'instante_s', 'dado', 'gravado_em'], linhas);
        } catch (erro) {
          window.alert('Não foi possível ler os eventos: ' + erro.message);
        } finally {
          botao.disabled = false; botao.textContent = 'Baixar';
        }
      } }
  ];

  /* ---------- EXPORTAR TUDO EM UM JSON ----------
     Um arquivo só, aninhado: participante → sessões → métricas,
     medidas extras, reações e eventos; mais as definições de cada
     medida e os agregados (por nível, animal, faixa etária e
     momento-chave). Os filtros do painel não se aplicam. */
  const DEFINICOES = {
    metricas: {
      duracao: 's: tempo de medição (só conta com a cena rodando)',
      tempo_exposto: 's: parte do tempo com pelo menos um animal visível',
      distancia_minima: 'm: menor distância, no chão, entre a cabeça e o animal visível mais próximo (só a movida pela pessoa)',
      distancia_media: 'm: média dessa distância no tempo exposto',
      aproximacao: 'm: quanto a pessoa andou em direção ao animal mais próximo',
      afastamento: 'm: quanto a pessoa andou para longe dele',
      recuos: 'nº: afastamentos de pelo menos 15 cm feitos pela pessoa',
      agitacao_media: '°/s: giro médio da cabeça',
      tempo_olhando: '0-1: fração do tempo exposto com algum animal num cone de 30° à frente do olhar',
      deslocamento: 'm: caminho total percorrido',
      aparicoes_vistas: 'nº: quantos deles a pessoa chegou a olhar',
      latencia_media: 's: tempo médio entre o animal surgir e a pessoa olhar',
      toques: 'nº de toques (Nível 5)',
      desconforto_maximo: '0-10: maior autorrelato', relatos_desconforto: 'nº de autorrelatos'
    },
    contexto: {
      dispositivo: 'computador (giro pelo mouse, recuo por tecla), celular e vrbox (giro da cabeça, recuo pelo controle), oculos (recuo é um passo). Compare agitação, sobressalto e recuos dentro do mesmo dispositivo.',
      distancia_nivel: 'm: distância de referência do nível (fixa por nível)',
      aparicoes: 'nº de animais que surgiram (decidido pelo sistema)',
      som_ligado: '0-1: fração do tempo com som', encerramento: 'como o nível terminou'
    },
    extras: {
      tempo_de_costas: '0-1: fração do tempo exposto com o animal mais próximo a mais de 100° da frente do olhar',
      tempo_alem_do_nivel: '0-1: fração do tempo mais perto de um animal do que a distância do nível',
      desconforto_primeiro: '0-10: primeiro autorrelato do nível', desconforto_ultimo: '0-10: último autorrelato do nível',
      desconforto_variacao: 'primeiro - último (positivo = diminuiu ao longo do nível); só com 2 relatos ou mais',
      rastreio_posicional: 'se o aparelho acompanhou a posição da cabeça (altura variou > 2 cm); sem isso, deslocamento_m e abaixou_m das reações ficam null'
    },
    reacoes: {
      tipos: { pes: 'do animal chegar aos pés até sair (até 8 s)',
               bote: '4 s desde o início do bote', rosto: 'passagem perto do rosto, até 1 s depois (até 7 s)',
               armario: '4 s desde a abertura de um armário com baratas, só com a pessoa a até 2 m da porta' },
      recuo_m: 'maior afastamento da pessoa em relação ao animal na janela',
      latencia_recuo_s: 'tempo até se afastar 15 cm (null se não se afastou)',
      deslocamento_m: 'maior afastamento 3D da cabeça em relação ao ponto onde o animal estava (só com rastreio posicional)',
      abaixou_m: 'quanto a cabeça desceu (só com rastreio posicional)',
      olhando: '0-1: fração da janela com o animal a menos de 30° do olhar',
      agitacao: '°/s na janela', agitacao_base: '°/s antes da janela',
      sobressalto: 'agitacao >= 60°/s e >= 2 x agitacao_base',
      distancia_min_m: 'menor distância ao animal na janela',
      desconforto: 'maior autorrelato na janela ou até 10 s depois',
      reacao: 'recuou (recuo >= 0,15 m; no rosto, com rastreio posicional, também cabeça >= 0,10 m ou abaixar >= 0,08 m), desviou (olhou < 30% da janela), permaneceu (nenhum dos dois)',
      indice_pes: '0-100, só nos pés: média de (1 - recuo/0,5 m), olhando e (sem sobressalto = 1). O desconforto fica de fora (só existe quando relatado) e vem ao lado. Descritivo, sem validação clínica; compare dentro do mesmo dispositivo.'
    },
    faixas_etarias: FAIXAS.map(function (f) { return f.nome; }).concat([SEM_IDADE.nome + ' (data de nascimento não informada)']),
    idade: 'anos completos na data do consentimento'
  };

  function resumoDeReacoes(lista) {
    const saida = {};
    TIPOS_DE_REACAO.forEach(function (t) {
      const l = lista.filter(function (r) { return r.tipo === t.id; });
      if (!l.length) { return; }
      const rec = l.filter(function (r) { return r.reacao === 'recuou'; });
      const arred = function (v, c) { return numero(v) ? +v.toFixed(c) : null; };
      saida[t.id] = {
        vezes: l.length, recuou: rec.length,
        desviou: l.filter(function (r) { return r.reacao === 'desviou'; }).length,
        permaneceu: l.filter(function (r) { return r.reacao === 'permaneceu'; }).length,
        proporcao_recuou: +(rec.length / l.length).toFixed(3),
        sobressaltos: l.filter(function (r) { return r.sobressalto; }).length,
        recuo_medio_m: arred(media(l.map(function (r) { return r.recuo_m; })), 3),
        latencia_media_recuo_s: arred(media(rec.map(function (r) { return r.latencia_recuo_s; })), 2),
        olhando_medio: arred(media(l.map(function (r) { return r.olhando; })), 3),
        desconforto_medio: arred(media(l.map(function (r) { return r.desconforto; })), 2),
        indice_pes_medio: t.id === 'pes' ? arred(media(l.map(indicePes)), 1) : undefined
      };
    });
    return saida;
  }

  function agregarSessoes(ss) {
    const arred = function (v, c) { return numero(v) ? +v.toFixed(c) : null; };
    const m = function (f, c) { return arred(media(ss.map(f)), c === undefined ? 2 : c); };
    return {
      sessoes: ss.length, concluidas: ss.filter(function (s) { return s.concluida; }).length,
      participantes: new Set(ss.map(function (s) { return s.participante && s.participante.linha.id; })).size,
      duracao_media_s: m(function (s) { return s.m.duracao; }, 1),
      tempo_exposto_medio_s: m(function (s) { return s.m.tempo_exposto; }, 1),
      distancia_minima_media_m: m(function (s) { return s.m.distancia_minima; }),
      distancia_media_m: m(function (s) { return s.m.distancia_media; }),
      recuos_medios: m(function (s) { return s.m.recuos; }),
      tempo_olhando_medio: m(function (s) { return s.m.tempo_olhando; }, 3),
      agitacao_media: m(function (s) { return s.m.agitacao_media; }, 1),
      latencia_media_s: m(function (s) { return s.m.latencia_media; }),
      tempo_de_costas_medio: m(function (s) { return s.extra && s.extra.tempo_de_costas; }, 3),
      tempo_alem_do_nivel_medio: m(function (s) { return s.extra && s.extra.tempo_alem_do_nivel; }, 3),
      desconforto_maximo_medio: m(function (s) { return s.m.desconforto_maximo; }, 1),
      tocaram: ss.filter(function (s) { return numero(s.m.toques) && s.m.toques > 0; }).length,
      desconforto_variacao_media: m(function (s) { return s.extra && s.extra.desconforto_variacao; }, 2),
      reacoes: resumoDeReacoes([].concat.apply([], ss.map(function (s) { return s.reacoes; })))
    };
  }

  /* as métricas da pessoa, sem as colunas de contexto (vão em
     "contexto"), sem "tocou" (é toques > 0) e sem o último relato
     (vai, com o primeiro e a variação, em "extras") */
  const METRICAS_DA_PESSOA = ['duracao', 'tempo_exposto', 'distancia_minima', 'distancia_media', 'aproximacao', 'afastamento',
    'recuos', 'agitacao_media', 'tempo_olhando', 'deslocamento', 'aparicoes_vistas', 'latencia_media', 'toques',
    'desconforto_maximo', 'relatos_desconforto'];
  function metricasDaSessao(m) {
    const saida = {};
    METRICAS_DA_PESSOA.forEach(function (c) { saida[c] = m[c] === undefined ? null : m[c]; });
    return saida;
  }

  async function exportarJSON(botao, comPessoais) {
    botao.disabled = true; botao.textContent = 'Lendo eventos…';
    try {
      const eventos = await lerTabela('eventos', 'select=sessao_id,tipo,dado,instante,criado_em');
      const eventosDa = new Map();
      eventos.forEach(function (e) {
        const l = eventosDa.get(e.sessao_id) || [];
        l.push({ tipo: e.tipo, instante_s: numero(e.instante) ? e.instante / 1000 : null, dado: e.dado, gravado_em: e.criado_em });
        eventosDa.set(e.sessao_id, l);
      });
      eventosDa.forEach(function (l) { l.sort(function (a, b) { return (a.instante_s || 0) - (b.instante_s || 0); }); });

      const participantes = dados.participantes.map(function (p) {
        const l = p.linha;
        const ss = p.sessoes.slice().sort(function (a, b) { return String(a.inicio).localeCompare(String(b.inicio)); });
        const concl = ss.filter(function (s) { return s.concluida; }).map(function (s) { return s.nivel; });
        const perfil = { sexo: l.sexo || null, curso: l.curso || null, usou_vr: l.usou_vr === undefined ? null : l.usou_vr, cadastro: l.criado_em || null };
        if (comPessoais) { perfil.email = l.email || null; perfil.nascimento = l.nascimento || null; }
        const todas = [].concat.apply([], ss.map(function (s) { return s.reacoes; }));
        return {
          codigo: p.codigo, id: l.id, idade: p.idade, faixa_etaria: p.faixa.nome, perfil: perfil,
          medo_declarado: p.medo, rastreio: p.rastreio || null,
          questionario_final: p.final ? p.final.respostas : null,
          resumo: {
            niveis_iniciados: ss.length, niveis_concluidos: concl.length,
            maior_nivel_concluido: concl.length ? Math.max.apply(null, concl) : null,
            indice_pes_medio: (function (v) { return numero(v) ? +v.toFixed(1) : null; })(media(todas.map(indicePes))),
            reacoes: resumoDeReacoes(todas)
          },
          sessoes: ss.map(function (s) {
            return {
              id: s.id, animal: s.animal, nivel: s.nivel, dispositivo: s.dispositivo || null,
              inicio: s.inicio, fim: s.fim, concluida: s.concluida,
              medo_declarado_do_animal: numero(p.medo[s.animal]) ? p.medo[s.animal] : null,
              contexto: s.temMetricas ? { distancia_nivel: s.m.distancia_nivel, aparicoes: s.m.aparicoes, som_ligado: s.m.som_ligado, encerramento: s.m.encerramento } : null,
              metricas: s.temMetricas ? metricasDaSessao(s.m) : null,
              extras: s.extra ? {
                tempo_de_costas: s.extra.tempo_de_costas, tempo_alem_do_nivel: s.extra.tempo_alem_do_nivel,
                desconforto_primeiro: s.extra.desconforto_primeiro === undefined ? null : s.extra.desconforto_primeiro,
                desconforto_ultimo: s.extra.desconforto_ultimo === undefined ? null : s.extra.desconforto_ultimo,
                desconforto_variacao: s.extra.desconforto_variacao === undefined ? null : s.extra.desconforto_variacao,
                rastreio_posicional: s.extra.rastreio_posicional === undefined ? null : s.extra.rastreio_posicional
              } : null,
              encarado: s.encarado,
              reacoes: s.reacoes.map(function (r) { return Object.assign({}, r, { indice_pes: indicePes(r) }); }),
              eventos: eventosDa.get(s.id) || []
            };
          })
        };
      });

      const sessoes = dados.sessoes;
      const json = {
        gerado_em: new Date().toISOString(),
        versao: 1,
        observacao: 'Dados descritivos de um protótipo acadêmico. Não são diagnóstico nem avaliação clínica.',
        dados_pessoais: comPessoais ? 'incluídos (e-mail e data de nascimento)' : 'sem e-mail e sem data de nascimento',
        definicoes: DEFINICOES,
        totais: { participantes: participantes.length, sessoes: sessoes.length, eventos: eventos.length },
        agregados: {
          por_nivel: NIVEIS.map(function (n) {
            return Object.assign({ nivel: n.numero, nome: n.nome }, agregarSessoes(sessoes.filter(function (s) { return s.nivel === n.numero; })));
          }),
          por_animal: ANIMAIS.map(function (a) {
            return Object.assign({ animal: a.id }, agregarSessoes(sessoes.filter(function (s) { return s.animal === a.id; })));
          }),
          por_dispositivo: DISPOSITIVOS.map(function (d) {
            return Object.assign({ dispositivo: d.id }, agregarSessoes(sessoes.filter(function (s) { return s.dispositivo === d.id; })));
          }),
          por_faixa_etaria: porFaixa(dados.participantes, sessoes).map(function (g) {
            const ids = new Set(dados.participantes.filter(function (p) { return p.faixa.id === g.faixa.id; }).map(function (p) { return p.linha.id; }));
            const arred = function (v, c) { return numero(v) ? +v.toFixed(c) : null; };
            return Object.assign({ faixa: g.faixa.nome, participantes_na_faixa: g.n, idade_media: arred(g.idadeMedia, 1),
              medo_medio_do_animal: arred(g.medo, 2), maior_nivel_concluido_medio: arred(g.maiorNivel, 2),
              questionario_final_medio: arred(g.final, 2) },
              agregarSessoes(sessoes.filter(function (s) { return s.participante && ids.has(s.participante.linha.id); })));
          }),
          reacoes_por_tipo: resumoDeReacoes([].concat.apply([], sessoes.map(function (s) { return s.reacoes; })))
        },
        participantes: participantes
      };
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'exposicao_vr_tudo_' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.append(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 2000);
    } catch (erro) {
      window.alert('Não foi possível gerar o JSON: ' + erro.message);
    } finally {
      botao.disabled = false; botao.textContent = 'Exportar tudo (JSON)';
    }
  }

  function desenharExportar() {
    const lista = $('#listaExportar');
    if (lista.childElementCount) { return; }
    {
      const botao = el('button', { classe: 'adm-botao', type: 'button', id: 'botaoJSON', texto: 'Exportar tudo (JSON)' });
      const pessoais = el('input', { type: 'checkbox', id: 'jsonPessoais' });
      botao.addEventListener('click', function () { exportarJSON(botao, pessoais.checked); });
      lista.append(el('div', { classe: 'adm-cartao adm-exportar__item adm-exportar__item--destaque' },
        el('div', null, el('h3', { texto: 'Tudo, em um arquivo' }),
          el('p', { classe: 'adm-texto-suave', texto: 'Participantes com perfil, idade e faixa etária, medo declarado, rastreio, questionário final e, dentro de cada um, as sessões com métricas, medidas extras, reações (com o índice aos pés) e todos os eventos. Traz também as definições de cada medida e os agregados por nível, animal, dispositivo, faixa etária e momento-chave.' }),
          el('label', { classe: 'adm-checagem' }, pessoais, ' incluir e-mail e data de nascimento'),
          el('code', { texto: 'exposicao_vr_tudo_AAAA-MM-DD.json' })), botao));
    }
    EXPORTACOES.forEach(function (x) {
      const botao = el('button', { classe: 'adm-botao', type: 'button', texto: 'Baixar' });
      botao.addEventListener('click', function () { x.gerar.call(x, botao); });
      lista.append(el('div', { classe: 'adm-cartao adm-exportar__item' },
        el('div', null, el('h3', { texto: x.titulo }), el('p', { classe: 'adm-texto-suave', texto: x.texto }),
          el('code', { texto: x.nome })), botao));
    });
  }

  /* ---------------------------------------------------------
     13. ATUALIZAÇÃO PERIÓDICA
     --------------------------------------------------------- */
  let relogio = null;
  function programarAtualizacao() {
    pararAtualizacao();
    if ($('#autoAtualizar').checked) {
      relogio = setInterval(function () {
        if (!document.hidden && dados && !detalhe.open) { atualizar(); }
      }, INTERVALO_ATUALIZACAO);
    }
  }
  function pararAtualizacao() { clearInterval(relogio); relogio = null; }
  $('#autoAtualizar').addEventListener('change', programarAtualizacao);
  $('#botaoAtualizar').addEventListener('click', function () { if (dados) { atualizar(); } });

  /* ---------------------------------------------------------
     14. INÍCIO: se a aba ainda tem sessão, entra direto
     --------------------------------------------------------- */
  if (!SUPABASE.url || !SUPABASE.chave) {
    mensagemEntrada.textContent = 'O endereço do banco não está configurado (js/comum/configuracao.js).';
    $('#botaoEntrar').disabled = true;
  } else if (sessao) {
    abrirPainel();
  }
})();
