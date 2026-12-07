-- AYO · Sécurité avant lancement (7 décembre 2026)
-- 1. Journal des activités suspectes (security_events), lisible par les administrateurs seulement
-- 2. Limite de requêtes par adresse IP (en plus de la limite par boutique)
-- 3. Contrôle côté serveur de chaque champ des formulaires publics
-- 4. Prix d'une commande recalculé par le serveur (paiement à la livraison compris)
-- 5. Droits d'accès réduits au strict nécessaire
-- Les refus sont renvoyés avec un code HTTP 400/429 SANS annuler la transaction :
-- le journal garde donc la trace de chaque tentative refusée.

-- ---------- 1. Journal ----------
create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null,
  workspace_id uuid,
  ip_hash text,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists security_events_created_idx on public.security_events (created_at desc);
create index if not exists security_events_kind_idx on public.security_events (kind, created_at desc);
alter table public.security_events enable row level security;
revoke all on public.security_events from anon, authenticated;

create table if not exists public.ip_hits (
  ip_hash text not null,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists ip_hits_idx on public.ip_hits (ip_hash, kind, at desc);
alter table public.ip_hits enable row level security;
revoke all on public.ip_hits from anon, authenticated;

-- Adresse IP du visiteur, transmise par la passerelle Supabase ; on ne garde qu'une empreinte.
create or replace function public._client_ip_hash()
returns text language plpgsql stable set search_path = '' as $$
declare h jsonb; ip text;
begin
  begin h := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then h := null; end;
  ip := coalesce(h->>'cf-connecting-ip', split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1), h->>'x-real-ip', 'inconnue');
  return left(md5('ayo-sel-2026|' || btrim(ip)), 16);
end $$;

create or replace function public._sec_log(p_kind text, p_ws uuid, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.security_events (kind, workspace_id, ip_hash, detail)
  values (left(p_kind, 40), p_ws, public._client_ip_hash(), coalesce(p_detail, '{}'::jsonb));
  if random() < 0.01 then
    delete from public.security_events where created_at < now() - interval '13 months';
    delete from public.ip_hits where at < now() - interval '1 day';
  end if;
end $$;

-- Refus propre : on note, on renvoie le code HTTP, et la transaction reste validée.
create or replace function public._reject(p_kind text, p_ws uuid, p_message text, p_status int default 400, p_detail jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public._sec_log(p_kind, p_ws, coalesce(p_detail, '{}'::jsonb) || jsonb_build_object('message', p_message));
  perform set_config('response.status', p_status::text, true);
  return jsonb_build_object('message', p_message, 'code', p_kind);
end $$;

create or replace function public._ip_rate_ok(p_kind text, p_max int, p_minutes int default 10)
returns boolean language plpgsql security definer set search_path = '' as $$
declare ip text := public._client_ip_hash(); n int;
begin
  select count(*) into n from public.ip_hits where ip_hash = ip and kind = p_kind and at > now() - make_interval(mins => p_minutes);
  if n >= p_max then return false; end if;
  insert into public.ip_hits (ip_hash, kind) values (ip, p_kind);
  return true;
end $$;

-- Texte court sans balise ni caractère de contrôle
create or replace function public._clean_ok(p text, p_min int, p_max int)
returns boolean language sql immutable set search_path = '' as $$
  select p is not null and char_length(btrim(p)) between p_min and p_max and p !~ '[<>\x00-\x08\x0b\x0c\x0e-\x1f]';
$$;

-- ---------- 4. Prix recalculé (même règle que la fonction serveur « paiement ») ----------
create or replace function public._expected_total(p_ws uuid, p_payload jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare pub jsonb; prices jsonb := '{}'::jsonb; c jsonb; k text; o jsonb; l jsonb; arr jsonb; i int;
        sub numeric := 0; exact boolean := true; q numeric; si int; unit numeric; code text; pct numeric := 0; maxpct numeric := 0;
        ship numeric; base numeric; builtin jsonb := '{"1":[3500,12000,17500,22000],"2":[3000,10500,15000,19500],"3":[3800,13500,19000,24500],"4":[1800,6500,9500,12000],"5":[6000,11500,16500,21500],"6":[3200,11000,16000,20500]}';
begin
  select coalesce(public_state, '{}'::jsonb) into pub from public.workspaces where id = p_ws;
  if coalesce(pub->'builtinCatalog', 'true'::jsonb) <> 'false'::jsonb then prices := builtin; end if;
  if jsonb_typeof(pub->'customProducts') = 'array' then
    for c in select * from jsonb_array_elements(pub->'customProducts') loop
      base := case when jsonb_typeof(c->'price') in ('number','string') and (c->>'price') ~ '^\d+(\.\d+)?$' then (c->>'price')::numeric else 0 end;
      if c ? 'id' and base > 0 then
        prices := prices || jsonb_build_object(c->>'id', jsonb_build_array(round(base / 100) * 100, round(base * 3.4 / 100) * 100, round(base * 4.9 / 100) * 100, round(base * 6.3 / 100) * 100));
      end if;
    end loop;
  end if;
  if jsonb_typeof(pub->'catalog') = 'object' then
    for k, o in select * from jsonb_each(pub->'catalog') loop
      if prices ? k and jsonb_typeof(o->'prices') = 'array' then
        arr := prices->k;
        for i in 0 .. jsonb_array_length(arr) - 1 loop
          if (o->'prices'->>i) ~ '^\d+(\.\d+)?$' and (o->'prices'->>i)::numeric > 0 then arr := jsonb_set(arr, array[i::text], to_jsonb((o->'prices'->>i)::numeric)); end if;
        end loop;
        prices := jsonb_set(prices, array[k], arr);
      end if;
    end loop;
  end if;
  if jsonb_typeof(p_payload->'lines') <> 'array' or jsonb_array_length(p_payload->'lines') = 0 or jsonb_array_length(p_payload->'lines') > 60 then
    return jsonb_build_object('error', 'le détail de la commande est illisible : rechargez la boutique et recommencez');
  end if;
  for l in select * from jsonb_array_elements(p_payload->'lines') loop
    k := l->>'pastryId';
    if k is null or not prices ? k then return jsonb_build_object('error', 'un produit de la commande n''est plus en vente : rechargez la boutique'); end if;
    if pub->'catalog'->k->'available' = 'false'::jsonb then return jsonb_build_object('error', 'un produit de la commande est en rupture : rechargez la boutique'); end if;
    q := case when (l->>'qty') ~ '^\d+(\.\d+)?$' then floor((l->>'qty')::numeric) else 0 end;
    if q < 1 or q > 100 then return jsonb_build_object('error', 'quantité invalide dans la commande'); end if;
    arr := prices->k;
    si := case when jsonb_typeof(l->'size') = 'number' and (l->>'size') ~ '^\d+$' and (l->>'size')::int < jsonb_array_length(arr) then (l->>'size')::int end;
    if si is null then
      exact := false;
      select min(x::numeric) into unit from jsonb_array_elements_text(arr) x where x::numeric > 0;
    else unit := (arr->>si)::numeric; end if;
    sub := sub + unit * q;
  end loop;
  code := upper(btrim(coalesce(p_payload->>'promoCode', '')));
  if jsonb_typeof(pub->'campaigns') = 'array' then
    for c in select * from jsonb_array_elements(pub->'campaigns') loop
      if coalesce(c->>'active', 'false') = 'true' and coalesce(c->>'promo', '') <> '' then
        base := least(50, greatest(0, case when (c->>'pct') ~ '^\d+(\.\d+)?$' then (c->>'pct')::numeric else 0 end));
        maxpct := greatest(maxpct, base);
        if code <> '' and pct = 0 and upper(c->>'promo') = code then pct := base; end if;
      end if;
    end loop;
  end if;
  ship := case when (p_payload->>'shipping') ~ '^\d+(\.\d+)?$' then round((p_payload->>'shipping')::numeric) else 0 end;
  if not ship = any (array[0, 1000, 1200, 1500, 2000, 3500]) or sub >= 35000 then ship := 0; end if;
  return jsonb_build_object('total', greatest(0, sub - round(sub * pct / 100) + ship), 'min', greatest(0, sub - round(sub * maxpct / 100)), 'exact', exact);
end $$;
revoke all on function public._expected_total(uuid, jsonb) from public, anon, authenticated;
grant execute on function public._expected_total(uuid, jsonb) to service_role;

-- ---------- 3. Formulaires publics contrôlés côté serveur ----------
drop function if exists public.place_order(text, jsonb);
create function public.place_order(p_slug text, p_order jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; v_ref text; v_amount numeric; v_client text; v_exp jsonb;
begin
  if not public._ip_rate_ok('order', 12) then return public._reject('limite_commandes', null, 'trop de commandes depuis cette connexion, réessayez dans quelques minutes', 429); end if;
  if p_order is null or jsonb_typeof(p_order) <> 'object' or pg_column_size(p_order) > 20000 then return public._reject('commande_invalide', null, 'commande invalide'); end if;
  select id into v_ws from public.workspaces where slug = lower(left(coalesce(p_slug, ''), 80));
  if v_ws is null then return public._reject('boutique_inconnue', null, 'boutique introuvable', 404, jsonb_build_object('slug', left(p_slug, 80))); end if;
  v_ref := p_order->>'ref';
  if v_ref is null or v_ref !~ '^[A-Za-z0-9_-]{3,40}$' then return public._reject('commande_invalide', v_ws, 'référence invalide'); end if;
  v_amount := case when (p_order->>'amountFcfa') ~ '^\d+(\.\d+)?$' then (p_order->>'amountFcfa')::numeric end;
  if v_amount is null or v_amount <= 0 or v_amount > 50000000 then return public._reject('commande_invalide', v_ws, 'montant invalide'); end if;
  v_client := coalesce(p_order->>'client', '');
  if char_length(v_client) > 160 or v_client ~ '[<>]' then return public._reject('champ_suspect', v_ws, 'nom ou téléphone du client invalide', 400, jsonb_build_object('champ', 'client')); end if;
  if jsonb_typeof(p_order->'items') = 'array' and jsonb_array_length(p_order->'items') > 60 then return public._reject('commande_invalide', v_ws, 'trop d''articles'); end if;
  -- le prix n'est jamais cru sur parole
  v_exp := public._expected_total(v_ws, p_order);
  if v_exp ? 'error' then return public._reject('commande_invalide', v_ws, v_exp->>'error', 409); end if;
  if (v_exp->>'exact')::boolean and abs(v_amount - (v_exp->>'total')::numeric) > 1
     or not (v_exp->>'exact')::boolean and v_amount + 1 < (v_exp->>'min')::numeric then
    return public._reject('prix_modifie', v_ws, 'le montant de la commande ne correspond pas aux prix de la boutique : rechargez la page et recommencez', 409,
      jsonb_build_object('ref', v_ref, 'demande', v_amount, 'attendu', v_exp->'total'));
  end if;
  if not public._rate_ok(v_ws, 'order') then return public._reject('limite_boutique', v_ws, 'trop de commandes, réessayez dans quelques minutes', 429); end if;
  insert into public.orders (workspace_id, ref, payload) values (v_ws, v_ref, p_order) on conflict (workspace_id, ref) do nothing;
  perform public._touch_customer(v_ws, coalesce(nullif(substring(v_client from '\(([^)]+)\)'), ''), v_client), btrim(split_part(v_client, '(', 1)), 'order');
  return to_jsonb(v_ref);
end $$;

drop function if exists public.book_slot(text, jsonb);
create function public.book_slot(p_slug text, p_booking jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; b jsonb := p_booking; v_ref text := p_booking->>'ref';
begin
  if not public._ip_rate_ok('booking', 6) then return public._reject('limite_reservations', null, 'trop de réservations depuis cette connexion, réessayez dans quelques minutes', 429); end if;
  if b is null or jsonb_typeof(b) <> 'object' or pg_column_size(b) > 4000 then return public._reject('reservation_invalide', null, 'réservation invalide'); end if;
  select id into v_ws from public.workspaces where slug = lower(left(coalesce(p_slug, ''), 80));
  if v_ws is null then return public._reject('boutique_inconnue', null, 'boutique introuvable', 404); end if;
  if v_ref is null or v_ref !~ '^[A-Za-z0-9_-]{3,40}$' then return public._reject('reservation_invalide', v_ws, 'référence invalide'); end if;
  if not public._clean_ok(b->>'name', 2, 80) then return public._reject('champ_suspect', v_ws, 'nom invalide (2 à 80 caractères, sans < ni >)', 400, jsonb_build_object('champ', 'name')); end if;
  if coalesce(b->>'phone', '') !~ '^[+0-9 ().-]{8,20}$' then return public._reject('reservation_invalide', v_ws, 'numéro de téléphone invalide'); end if;
  if not public._clean_ok(b->>'day', 1, 40) then return public._reject('reservation_invalide', v_ws, 'date invalide'); end if;
  if coalesce(b->>'slot', '') <> '' and not public._clean_ok(b->>'slot', 1, 40) then return public._reject('champ_suspect', v_ws, 'créneau invalide', 400, jsonb_build_object('champ', 'slot')); end if;
  if coalesce(b->>'eventType', '') <> '' and not public._clean_ok(b->>'eventType', 1, 60) then return public._reject('champ_suspect', v_ws, 'type d''événement invalide', 400, jsonb_build_object('champ', 'eventType')); end if;
  if coalesce(b->>'guests', '1') !~ '^\d{1,3}$' or coalesce((b->>'guests')::int, 1) not between 1 and 500 then return public._reject('reservation_invalide', v_ws, 'nombre de personnes invalide'); end if;
  if coalesce(b->>'estimateFcfa', '0') !~ '^\d{1,9}(\.\d+)?$' then return public._reject('reservation_invalide', v_ws, 'estimation invalide'); end if;
  if not public._rate_ok(v_ws, 'booking') then return public._reject('limite_boutique', v_ws, 'trop de réservations, réessayez dans quelques minutes', 429); end if;
  insert into public.bookings (workspace_id, ref, name, phone, day, slot, guests, event_type, estimate_fcfa)
  values (v_ws, v_ref, btrim(b->>'name'), btrim(b->>'phone'), btrim(b->>'day'), coalesce(b->>'slot', ''), coalesce((b->>'guests')::int, 1), coalesce(b->>'eventType', ''), coalesce((b->>'estimateFcfa')::numeric, 0)::bigint)
  on conflict (workspace_id, ref) do nothing;
  perform public._touch_customer(v_ws, b->>'phone', b->>'name', 'booking');
  return to_jsonb(v_ref);
end $$;

drop function if exists public.send_message(text, jsonb);
create function public.send_message(p_slug text, p_message jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; m jsonb := p_message; v_ref text := p_message->>'ref';
begin
  if not public._ip_rate_ok('message', 6) then return public._reject('limite_messages', null, 'trop de messages depuis cette connexion, réessayez dans quelques minutes', 429); end if;
  if m is null or jsonb_typeof(m) <> 'object' or pg_column_size(m) > 5000 then return public._reject('message_invalide', null, 'message invalide'); end if;
  select id into v_ws from public.workspaces where slug = lower(left(coalesce(p_slug, ''), 80));
  if v_ws is null then return public._reject('boutique_inconnue', null, 'boutique introuvable', 404); end if;
  if v_ref is null or v_ref !~ '^[A-Za-z0-9_-]{3,40}$' then return public._reject('message_invalide', v_ws, 'référence invalide'); end if;
  if not public._clean_ok(m->>'name', 2, 80) then return public._reject('champ_suspect', v_ws, 'nom invalide (2 à 80 caractères, sans < ni >)', 400, jsonb_build_object('champ', 'name')); end if;
  if coalesce(m->>'email', '') <> '' and (char_length(m->>'email') > 160 or (m->>'email') !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$') then return public._reject('message_invalide', v_ws, 'adresse e-mail invalide'); end if;
  if coalesce(m->>'topic', '') <> '' and not public._clean_ok(m->>'topic', 1, 80) then return public._reject('champ_suspect', v_ws, 'sujet invalide', 400, jsonb_build_object('champ', 'topic')); end if;
  if char_length(btrim(coalesce(m->>'body', ''))) not between 2 and 2000 then return public._reject('message_invalide', v_ws, 'message vide ou trop long (2000 caractères au plus)'); end if;
  if not public._rate_ok(v_ws, 'message') then return public._reject('limite_boutique', v_ws, 'trop de messages, réessayez dans quelques minutes', 429); end if;
  insert into public.messages (workspace_id, ref, name, email, topic, body)
  values (v_ws, v_ref, btrim(m->>'name'), coalesce(btrim(m->>'email'), ''), coalesce(m->>'topic', ''), btrim(m->>'body'))
  on conflict (workspace_id, ref) do nothing;
  perform public._touch_customer(v_ws, m->>'email', m->>'name', 'message');
  return to_jsonb(v_ref);
end $$;

drop function if exists public.post_review(text, jsonb);
create function public.post_review(p_slug text, p_review jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_ws uuid; r jsonb := p_review; v_id uuid;
begin
  if not public._ip_rate_ok('review', 4) then return public._reject('limite_avis', null, 'trop d''avis depuis cette connexion, réessayez dans quelques minutes', 429); end if;
  if r is null or jsonb_typeof(r) <> 'object' or pg_column_size(r) > 3000 then return public._reject('avis_invalide', null, 'avis invalide'); end if;
  select id into v_ws from public.workspaces where slug = lower(left(coalesce(p_slug, ''), 80));
  if v_ws is null then return public._reject('boutique_inconnue', null, 'boutique introuvable', 404); end if;
  if not public._clean_ok(r->>'author', 2, 60) then return public._reject('champ_suspect', v_ws, 'nom invalide (2 à 60 caractères, sans < ni >)', 400, jsonb_build_object('champ', 'author')); end if;
  if coalesce(r->>'stars', '') !~ '^[1-5]$' then return public._reject('avis_invalide', v_ws, 'note invalide (1 à 5 étoiles)'); end if;
  if coalesce(r->>'item', '') <> '' and not public._clean_ok(r->>'item', 1, 80) then return public._reject('champ_suspect', v_ws, 'produit invalide', 400, jsonb_build_object('champ', 'item')); end if;
  if char_length(btrim(coalesce(r->>'comment', ''))) not between 3 and 1000 then return public._reject('avis_invalide', v_ws, 'commentaire vide ou trop long (1000 caractères au plus)'); end if;
  if not public._rate_ok(v_ws, 'review') then return public._reject('limite_boutique', v_ws, 'trop d''avis, réessayez dans quelques minutes', 429); end if;
  insert into public.reviews (workspace_id, author, stars, item, comment)
  values (v_ws, btrim(r->>'author'), (r->>'stars')::int, coalesce(btrim(r->>'item'), ''), btrim(r->>'comment'))
  returning id into v_id;
  return to_jsonb(v_id);
end $$;

create or replace function public.track_view(p_page text, p_path text, p_shop text default null, p_ref text default null, p_device text default null, p_lang text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_page not in ('accueil','espace','boutique','confidentialite','conditions','404','admin') then return; end if;
  if not public._ip_rate_ok('vue', 120) then return; end if;
  insert into public.page_views (page, path, shop_slug, referrer_host, device, lang)
  values (p_page, left(coalesce(p_path,'/'),200), left(nullif(p_shop,''),80), left(nullif(p_ref,''),120),
          case when p_device in ('mobile','tablette','ordinateur') then p_device end, left(nullif(p_lang,''),10));
  if random() < 0.02 then delete from public.page_views where created_at < now() - interval '13 months'; end if;
end $$;

-- Fonctions internes : jamais appelables depuis l'extérieur
do $$ declare f text; begin
  foreach f in array array['public._client_ip_hash()','public._sec_log(text,uuid,jsonb)','public._reject(text,uuid,text,int,jsonb)',
    'public._ip_rate_ok(text,int,int)','public._clean_ok(text,int,int)','public._rate_ok(uuid,text)','public._touch_customer(uuid,text,text,text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.place_order(text, jsonb), public.book_slot(text, jsonb), public.send_message(text, jsonb), public.post_review(text, jsonb) to anon, authenticated;
revoke all on function public.place_order(text, jsonb), public.book_slot(text, jsonb), public.send_message(text, jsonb), public.post_review(text, jsonb) from public;
grant execute on function public.place_order(text, jsonb), public.book_slot(text, jsonb), public.send_message(text, jsonb), public.post_review(text, jsonb) to anon, authenticated;

-- Journal lisible par les administrateurs
create or replace function public.admin_security_events(p_days int default 30)
returns table (created_at timestamptz, kind text, shop text, ip_hash text, detail jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._admin_guard();
  return query select e.created_at, e.kind, coalesce(w.name, w.slug, ''), e.ip_hash, e.detail
    from public.security_events e left join public.workspaces w on w.id = e.workspace_id
   where e.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 400))
   order by e.created_at desc limit 500;
end $$;
revoke all on function public.admin_security_events(int) from public, anon;
grant execute on function public.admin_security_events(int) to authenticated;

-- ---------- 5. Droits réduits ----------
-- Les visiteurs anonymes ne passent que par les fonctions publiques : aucun accès direct aux tables.
revoke all on all tables in schema public from anon;
-- Les commerçants connectés : lecture/écriture de leurs propres lignes (règles RLS), rien de plus.
revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke all on public.platform_admins, public.admin_actions, public.admin_followups, public.admin_requests,
              public.deleted_accounts, public.payment_accounts, public.page_views from authenticated;
-- Ancienne table « user » vide et inutilisée, lisible par tout le monde : fermée.
drop policy if exists "Enable read access for all users" on public."user";
revoke all on public."user" from anon, authenticated;
-- Valeurs par défaut pour les futures tables
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;

-- Photos : 300 fichiers au plus par commerçant (taille 2 Mo et JPEG/PNG/WebP déjà imposés par le bucket)
drop policy if exists "photos : ajout dans son dossier" on storage.objects;
create policy "photos : ajout dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select count(*) from storage.objects o where o.bucket_id = 'photos' and (storage.foldername(o.name))[1] = (select auth.uid())::text) < 300);
