-- B. Corte independente. Só com plano de clientes aprovado, A ativa e S19
-- ensaiado. Nenhum fallback repõe a publicação de fichas.
set local com22a.fase='B-corte-aprovado';
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=pg_catalog;
do $cut$
declare antes jsonb; depois jsonb; flags jsonb;
begin
 if current_setting('com22a.fase',true) is distinct from 'B-corte-aprovado'
    or current_user<>'postgres' then raise exception 'Corte não autorizado'; end if;
 if (select count(*) from pg_trigger where tgfoid='com13_integridade.com22a_sinal()'::regprocedure
   and tgenabled in ('O','A') and tgdeferrable and tginitdeferred and
   (tgrelid,tgname) in (('public.fichas'::regclass,'com22a_ficha_vinculo'),
    ('public.fichas'::regclass,'com22a_ficha_edicao'),('public.mesas'::regclass,'com22a_xerife'),
    ('public.membros_mesa'::regclass,'com22a_membro'),
    ('public.membros_mesa'::regclass,'com22a_membro_edicao')))<>5
 or (select count(*) from pg_trigger where tgrelid='public.mesa_combate_sinais'::regclass
   and tgfoid='com13_integridade.com22a_agrupar()'::regprocedure and tgenabled in ('O','A'))<>2
 or exists(select from pg_publication_tables where schemaname='com13_integridade' and tablename='com22a_ultima_revisao')
 or not exists(select from pg_publication_rel pr join pg_publication p on p.oid=pr.prpubid
   where p.pubname='supabase_realtime' and not p.puballtables and p.pubinsert and p.pubupdate
   and pr.prrelid='public.fichas'::regclass)
 or exists(select from pg_publication_namespace pn join pg_publication p on pn.pnpubid=p.oid
   where p.pubname='supabase_realtime' and pn.pnnspid='public'::regnamespace)
 or exists(select from pg_publication_tables where pubname<>'supabase_realtime'
   and schemaname='public' and tablename='fichas')
 or (select count(*) from pg_publication_tables where pubname='supabase_realtime'
   and schemaname='public' and tablename in ('mesa_mapa_sinais','mesa_combate_sinais')
   and rowfilter is null)<>2
 then raise exception 'Publicação ou sinalização divergente'; end if;
 select to_jsonb(p) into flags from pg_publication p where pubname='supabase_realtime';
 select jsonb_agg(to_jsonb(t) order by schemaname,tablename) into antes
 from pg_publication_tables t where pubname='supabase_realtime'
 and (schemaname,tablename)<>('public','fichas');

 alter publication supabase_realtime drop table public.fichas;

 select jsonb_agg(to_jsonb(t) order by schemaname,tablename) into depois
 from pg_publication_tables t where pubname='supabase_realtime';
 if antes is distinct from depois or flags is distinct from
    (select to_jsonb(p) from pg_publication p where pubname='supabase_realtime')
    or exists(select from pg_publication_tables where schemaname='public' and tablename='fichas')
 then raise exception 'Falha de isolamento do corte'; end if;
end $cut$;
