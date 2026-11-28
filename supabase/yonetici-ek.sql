-- Yönetim sayfası ekleri: üyelere mesaj, son giriş IP/cihaz ve ban durumu.
-- yonetici.sql'den SONRA çalıştır. Supabase > SQL Editor > New query: tamamını yapıştırıp "Run".

-- Yöneticinin üyelere gönderdiği mesajlar (alici boşsa herkese)
create table if not exists public.mesajlar (
  id         uuid primary key default gen_random_uuid(),
  alici      uuid references auth.users(id) on delete cascade,
  metin      text not null check (char_length(metin) between 1 and 2000),
  gonderen   uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.mesajlar enable row level security;
drop policy if exists "kendi mesajlari" on public.mesajlar;
create policy "kendi mesajlari" on public.mesajlar
  for select to authenticated
  using (alici is null or alici = auth.uid());
revoke all on public.mesajlar from anon, authenticated;
grant select on public.mesajlar to authenticated;   -- yazma yalnızca sunucudan (yönetici API'si)

-- Özet fonksiyonu: son giriş IP'si, cihaz ve ban durumu eklendi
drop function if exists public.yonetici_ozet();
create or replace function public.yonetici_ozet()
returns table (
  user_id uuid, email text, kayit timestamptz, son_giris timestamptz,
  ilan_toplam int, ilan_acik int, ilan_basvurulan int,
  telegram_ad text, telegram_bagli boolean,
  puanlar jsonb, katip_deneme int, katip_en_iyi int, katip_ders int,
  son_ip text, son_cihaz text, son_etkinlik timestamptz, banli boolean
)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.yonetici_mi() then raise exception 'yetkisiz'; end if;
  return query
  select u.id, u.email::text, u.created_at, u.last_sign_in_at,
    (select count(*)::int from public.ilanlar i where i.user_id = u.id),
    (select count(*)::int from public.ilanlar i where i.user_id = u.id and i.durum = 'takipte' and i.son_basvuru >= current_date),
    (select count(*)::int from public.ilanlar i where i.user_id = u.id and i.durum in ('basvurdum', 'sinav', 'kazandim', 'olmadi')),
    t.ad, coalesce(t.chat_id is not null, false),
    coalesce(p.data, '{}'::jsonb) - 'gizliIlanlar' - 'katiplik' - 'okunanMesajlar',
    coalesce(jsonb_array_length(case when jsonb_typeof(p.data -> 'katiplik' -> 'sonuclar') = 'array' then p.data -> 'katiplik' -> 'sonuclar' end), 0),
    (select max((r ->> 'd')::int) from jsonb_array_elements(
       case when jsonb_typeof(p.data -> 'katiplik' -> 'sonuclar') = 'array' then p.data -> 'katiplik' -> 'sonuclar' else '[]'::jsonb end) r
     where (r ->> 'sure') = '180'),
    (select count(*)::int from jsonb_each(
       case when jsonb_typeof(p.data -> 'katiplik' -> 'dersler') = 'object' then p.data -> 'katiplik' -> 'dersler' else '{}'::jsonb end) e
     where (e.value ->> 'ok') = 'true'),
    ss.ip, ss.cihaz, ss.zaman,
    coalesce(u.banned_until > now(), false)
  from auth.users u
  left join public.telegram t on t.user_id = u.id
  left join public.puanlar p on p.user_id = u.id
  left join lateral (
    select host(s.ip) as ip, s.user_agent as cihaz, coalesce(s.refreshed_at, s.updated_at, s.created_at) as zaman
    from auth.sessions s where s.user_id = u.id
    order by coalesce(s.refreshed_at, s.updated_at, s.created_at) desc limit 1
  ) ss on true
  order by u.created_at;
end $$;
revoke all on function public.yonetici_ozet() from public, anon;
grant execute on function public.yonetici_ozet() to authenticated;
