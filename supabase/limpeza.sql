-- =========================================================
-- LIMPEZA DO BANCO: MANTER UM PARTICIPANTE, APAGAR O RESTO
-- ---------------------------------------------------------
-- Para usar no SQL Editor do Supabase, em três passos.
-- Rode um passo de cada vez (selecione o trecho e clique em
-- Run). Nada aqui apaga a conta de administradora nem mexe na
-- estrutura das tabelas.
--
-- ANTES DE TUDO: faça uma cópia. Na área do pesquisador, aba
-- Exportar, clique em "Exportar tudo (JSON)" e guarde o arquivo.
-- O que for apagado aqui não volta.
-- =========================================================


-- ---------------------------------------------------------
-- PASSO 1. VER quem está no banco
-- Anote o CÓDIGO (P01, P02...) da pessoa real que vai ficar.
-- ---------------------------------------------------------
select p.codigo,
       p.email,
       to_char(p.criado_em, 'DD/MM/YYYY HH24:MI') as cadastro,
       (select count(*) from sessoes s where s.participante_id = p.id) as sessoes,
       (select count(*) from respostas_finais f where f.participante_id = p.id) as questionario_final
  from participantes p
 order by p.criado_em;

-- sessões feitas sem cadastro (testes): também serão apagadas
select count(*) as sessoes_sem_participante
  from sessoes
 where participante_id is null
    or participante_id not in (select id from participantes);


-- ---------------------------------------------------------
-- PASSO 2. CONFERIR o que vai sair
-- Troque 'P00' pelo código anotado no passo 1 (nos DOIS
-- lugares deste passo e no passo 3).
-- ---------------------------------------------------------
with manter as (select id from participantes where codigo = 'P00'),
     sessoes_manter as (select id from sessoes where participante_id in (select id from manter))
select 'participantes' as tabela,
       (select count(*) from participantes where id not in (select id from manter)) as vai_apagar,
       (select count(*) from participantes where id in (select id from manter)) as fica
union all
select 'sessoes',
       (select count(*) from sessoes where id not in (select id from sessoes_manter)),
       (select count(*) from sessoes where id in (select id from sessoes_manter))
union all
select 'eventos',
       (select count(*) from eventos where sessao_id is null or sessao_id not in (select id from sessoes_manter)),
       (select count(*) from eventos where sessao_id in (select id from sessoes_manter))
union all
select 'metricas',
       (select count(*) from metricas where sessao_id is null or sessao_id not in (select id from sessoes_manter)),
       (select count(*) from metricas where sessao_id in (select id from sessoes_manter))
union all
select 'respostas_perfil',
       (select count(*) from respostas_perfil where participante_id is null or participante_id not in (select id from manter)),
       (select count(*) from respostas_perfil where participante_id in (select id from manter))
union all
select 'rastreio',
       (select count(*) from rastreio where participante_id is null or participante_id not in (select id from manter)),
       (select count(*) from rastreio where participante_id in (select id from manter))
union all
select 'respostas_finais',
       (select count(*) from respostas_finais where participante_id is null or participante_id not in (select id from manter)),
       (select count(*) from respostas_finais where participante_id in (select id from manter));
-- A linha "participantes" tem de mostrar fica = 1. Se mostrar 0,
-- o código está errado: corrija antes do passo 3.


-- ---------------------------------------------------------
-- PASSO 3. APAGAR
-- Troque 'P00' pelo mesmo código. Tudo acontece de uma vez:
-- se o código não existir, NADA é apagado (o bloco para com um
-- erro e o banco fica como estava).
-- A ordem importa: primeiro o que aponta para sessões e
-- participantes, depois eles.
-- ---------------------------------------------------------
do $$
declare
  codigo_manter constant text := 'P00';
  manter uuid;
  n integer;
begin
  select id into manter from participantes where codigo = codigo_manter;
  if manter is null then
    raise exception 'Não existe participante com o código %. Nada foi apagado.', codigo_manter;
  end if;

  delete from eventos
   where sessao_id is null
      or sessao_id not in (select id from sessoes where participante_id = manter);
  get diagnostics n = row_count; raise notice 'eventos apagados: %', n;

  delete from metricas
   where sessao_id is null
      or sessao_id not in (select id from sessoes where participante_id = manter);
  get diagnostics n = row_count; raise notice 'metricas apagadas: %', n;

  delete from sessoes where participante_id is distinct from manter;
  get diagnostics n = row_count; raise notice 'sessoes apagadas: %', n;

  delete from respostas_perfil where participante_id is distinct from manter;
  get diagnostics n = row_count; raise notice 'respostas_perfil apagadas: %', n;

  delete from rastreio where participante_id is distinct from manter;
  get diagnostics n = row_count; raise notice 'rastreio apagado: %', n;

  delete from respostas_finais where participante_id is distinct from manter;
  get diagnostics n = row_count; raise notice 'respostas_finais apagadas: %', n;

  delete from participantes where id <> manter;
  get diagnostics n = row_count; raise notice 'participantes apagados: %', n;
end $$;


-- ---------------------------------------------------------
-- PASSO 4 (opcional). Renumerar
-- A pessoa que ficou mantém o código que tinha (P07, por
-- exemplo) e o próximo cadastro continuaria de onde a contagem
-- parou. Se preferir que ela vire P01 e o próximo seja P02,
-- troque 'P00' pelo código dela e rode:
-- ---------------------------------------------------------
-- update participantes set codigo = 'P01' where codigo = 'P00';
-- select setval('seq_codigo_participante', 1);   -- o próximo será P02
