-- Função da plataforma (security definer) exposta a anon/authenticated pelo advisor de segurança.
-- Pode não existir no banco local: revoga só se existir.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
