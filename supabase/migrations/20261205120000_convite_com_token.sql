-- Cadastro sem confirmação de e-mail: o link do convite leva o id do convite (uuid aleatório, só a
-- administradora o vê) e o signUp o manda em user_metadata.convite. Quem recebeu o e-mail da
-- administradora tem o id; quem só sabe o endereço convidado, não.
set lock_timeout = '5s';

create or replace function private.before_user_created_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.convite c
    where lower(c.email::text) = lower(event -> 'user' ->> 'email')
      and c.id::text = event -> 'user' -> 'user_metadata' ->> 'convite'
      and c.usado_em is null
      and c.expira_em > now()
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 400,
    'message', 'Não foi possível concluir o cadastro.'
  ));
end;
$$;

-- Mesma regra no trigger, para valer mesmo com o hook desligado. session_user: o Auth conecta como
-- supabase_auth_admin; seed e testes (postgres) criam usuários sem token.
create or replace function private.ao_criar_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_convite_id uuid;
  v_clinica_id uuid;
  v_papel text;
begin
  select c.id, c.clinica_id, c.papel into v_convite_id, v_clinica_id, v_papel
  from public.convite c
  where lower(c.email::text) = lower(new.email)
    and c.usado_em is null
    and c.expira_em > now()
    and (session_user <> 'supabase_auth_admin' or c.id::text = new.raw_user_meta_data ->> 'convite')
  order by c.criado_em desc
  limit 1
  for update;

  if not found then
    raise exception 'Não foi possível concluir o cadastro.' using errcode = '42501';
  end if;

  insert into public.membro (clinica_id, usuario_id, papel, nome_exibicao)
  values (
    v_clinica_id,
    new.id,
    v_papel,
    -- só exibição; nunca usado em autorização
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(new.email, '@', 1))
  );

  update public.convite set usado_em = now() where id = v_convite_id;

  return new;
end;
$$;
