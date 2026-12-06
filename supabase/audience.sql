-- AYO — Mesure d'audience sans cookie (appliquée le 6 décembre 2026)
-- Une ligne par page vue, seulement après l'accord du visiteur. Pas d'adresse IP. Conservation 13 mois.
create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  page text not null check (page in ('accueil','espace','boutique','confidentialite','conditions','404','admin')),
  path text not null check (char_length(path) <= 200),
  shop_slug text check (char_length(shop_slug) <= 80),
  referrer_host text check (char_length(referrer_host) <= 120),
  device text check (device in ('mobile','tablette','ordinateur')),
  lang text check (char_length(lang) <= 10)
);
create index if not exists page_views_created_at_idx on public.page_views (created_at desc);
alter table public.page_views enable row level security;
revoke all on public.page_views from anon, authenticated;

create or replace function public.track_view(p_page text, p_path text, p_shop text default null, p_ref text default null, p_device text default null, p_lang text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_page not in ('accueil','espace','boutique','confidentialite','conditions','404','admin') then return; end if;
  insert into public.page_views (page, path, shop_slug, referrer_host, device, lang)
  values (p_page, left(coalesce(p_path,'/'),200), left(nullif(p_shop,''),80), left(nullif(p_ref,''),120),
          case when p_device in ('mobile','tablette','ordinateur') then p_device end, left(nullif(p_lang,''),10));
  if random() < 0.02 then
    delete from public.page_views where created_at < now() - interval '13 months';
  end if;
end $$;
revoke all on function public.track_view(text,text,text,text,text,text) from public;
grant execute on function public.track_view(text,text,text,text,text,text) to anon, authenticated;

-- admin_audience(p_days) : résumé pour la page admin (réservé aux administrateurs AYO). Voir la migration « mesure_audience ».
