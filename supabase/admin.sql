-- =========================================================
-- ACESSO DO ADMINISTRADOR (painel em admin.html)
-- ---------------------------------------------------------
-- O esquema.sql deixa o banco assim: QUALQUER UM PODE INSERIR,
-- NINGUÉM PODE LER pela chave pública. É o que protege os dados
-- dos participantes, porque a chave pública está no código do
-- site.
--
-- Este arquivo abre UMA porta de leitura, e só uma: a pessoa que
-- entrou com e-mail e senha (Supabase Auth) E está na tabela
-- "administradores". Quem não entrou continua sem ler nada.
-- Quem entrou mas não é administrador também não lê nada.
--
-- Nada aqui permite alterar ou apagar dados: o painel só lê.
--
-- COMO INSTALAR (uma vez só, depois do esquema.sql)
--
--   1. Supabase → Authentication → Users → "Add user" →
--      "Create new user": o seu e-mail e uma senha forte,
--      com "Auto Confirm User" marcado.
--
--   2. Supabase → Authentication → Sign In / Providers:
--      DESLIGUE "Allow new users to sign up". Assim ninguém
--      cria conta pelo site. (Mesmo ligado, uma conta nova não
--      leria nada, porque não estaria em "administradores";
--      desligar só evita contas inúteis.)
--
--   3. Supabase → SQL Editor → cole este arquivo → Run.
--
--   4. Ainda no SQL Editor, cadastre-se como administradora,
--      trocando o e-mail pelo que você usou no passo 1:
--
--        insert into administradores (user_id)
--        select id from auth.users where email = 'SEU_EMAIL_AQUI'
--        on conflict do nothing;
--
--      (O e-mail não fica gravado neste arquivo de propósito:
--      o repositório pode ser público.)
--
--   5. Abra admin.html no site e entre com o e-mail e a senha.
--
-- Pode rodar este arquivo de novo sem estragar nada.
-- =========================================================

-- ---------------------------------------------------------
-- 1. QUEM É ADMINISTRADOR
-- Uma linha por conta do Supabase Auth com permissão de
-- leitura. Apagar a linha tira o acesso na hora.
-- ---------------------------------------------------------
create table if not exists administradores (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  criado_em  timestamptz default now()
);

alter table administradores enable row level security;

-- Cada conta enxerga só a própria linha: é como a página
-- descobre se quem entrou é administrador.
grant select on administradores to authenticated;
drop policy if exists ver_a_si_mesmo on administradores;
create policy ver_a_si_mesmo on administradores
  for select to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------
-- 2. A PERGUNTA "QUEM ESTÁ PEDINDO É ADMINISTRADOR?"
--
-- SECURITY DEFINER: a função consulta "administradores" com os
-- poderes de quem a criou, e não de quem perguntou. Sem isso,
-- cada política de leitura dependeria de outra política de
-- leitura, e a pergunta ficaria circular.
-- search_path fixo pelo mesmo motivo do esquema.sql.
-- ---------------------------------------------------------
create or replace function eh_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from administradores where user_id = auth.uid()
  );
$$;

revoke all on function eh_admin() from public;
grant execute on function eh_admin() to authenticated;

-- ---------------------------------------------------------
-- 3. LEITURA DAS SETE TABELAS, SÓ PARA ADMINISTRADOR
--
-- GRANT diz que o papel "authenticated" pode fazer SELECT;
-- a POLICY diz em quais linhas: em todas, se eh_admin(), e em
-- nenhuma, se não. O papel "anon" (a chave pública) continua
-- sem GRANT de leitura.
-- ---------------------------------------------------------
grant select on
  participantes, respostas_perfil, sessoes,
  eventos, metricas, respostas_finais, rastreio
  to authenticated;

do $$
declare t text;
begin
  foreach t in array array['participantes', 'respostas_perfil', 'sessoes',
                           'eventos', 'metricas', 'respostas_finais',
                           'rastreio']
  loop
    execute format('drop policy if exists %I on %I', 'ler_admin_' || t, t);
    execute format(
      'create policy %I on %I for select to authenticated using (eh_admin())',
      'ler_admin_' || t, t);
  end loop;
end $$;

-- Nenhuma política de UPDATE ou DELETE é criada: nem o
-- administrador altera ou apaga dados pelo site. Correções, se
-- precisarem acontecer, são feitas no painel do Supabase.

-- =========================================================
-- CONFERÊNCIA
-- Depois do passo 4, isto deve listar a sua conta:
--
--   select u.email, a.criado_em
--     from administradores a join auth.users u on u.id = a.user_id;
-- =========================================================
