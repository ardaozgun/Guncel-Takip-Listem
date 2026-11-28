-- Yönetim sayfası için: yöneticiler tablosu ve yalnızca yöneticinin çağırabildiği özet sorguları.
-- Supabase > SQL Editor > New query: bu dosyanın tamamını yapıştırıp "Run" de.
-- Sonra kendini yönetici yapmak için en alttaki satırı kendi e-postanla çalıştır.

create table if not exists public.yoneticiler (
  user_id uuid primary key references auth.users(id) on delete cascade,
  eklenme timestamptz not null default now()
);
alter table public.yoneticiler enable row level security;  -- politika yok: yalnızca aşağıdaki fonksiyonlar okur
revoke all on public.yoneticiler from anon, authenticated;

-- Giriş yapan kişi yönetici mi?
create or replace function public.yonetici_mi()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.yoneticiler y where y.user_id = auth.uid()); $$;

-- Bütün üyelerin özeti (yalnızca yönetici)
create or replace function public.yonetici_ozet()
returns table (
  user_id uuid, email text, kayit timestamptz, son_giris timestamptz,
  ilan_toplam int, ilan_acik int, ilan_basvurulan int,
  telegram_ad text, telegram_bagli boolean,
  puanlar jsonb, katip_deneme int, katip_en_iyi int, katip_ders int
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
    coalesce(p.data, '{}'::jsonb) - 'gizliIlanlar' - 'katiplik',
    coalesce(jsonb_array_length(case when jsonb_typeof(p.data -> 'katiplik' -> 'sonuclar') = 'array' then p.data -> 'katiplik' -> 'sonuclar' end), 0),
    (select max((r ->> 'd')::int) from jsonb_array_elements(
       case when jsonb_typeof(p.data -> 'katiplik' -> 'sonuclar') = 'array' then p.data -> 'katiplik' -> 'sonuclar' else '[]'::jsonb end) r
     where (r ->> 'sure') = '180'),
    (select count(*)::int from jsonb_each(
       case when jsonb_typeof(p.data -> 'katiplik' -> 'dersler') = 'object' then p.data -> 'katiplik' -> 'dersler' else '{}'::jsonb end) e
     where (e.value ->> 'ok') = 'true')
  from auth.users u
  left join public.telegram t on t.user_id = u.id
  left join public.puanlar p on p.user_id = u.id
  order by u.created_at;
end $$;

-- Bir üyenin ilanları (yalnızca yönetici)
create or replace function public.yonetici_ilanlar(hedef uuid)
returns setof public.ilanlar
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.yonetici_mi() then raise exception 'yetkisiz'; end if;
  return query select * from public.ilanlar where user_id = hedef order by son_basvuru;
end $$;

revoke all on function public.yonetici_mi() from public, anon;
revoke all on function public.yonetici_ozet() from public, anon;
revoke all on function public.yonetici_ilanlar(uuid) from public, anon;
grant execute on function public.yonetici_mi() to authenticated;
grant execute on function public.yonetici_ozet() to authenticated;
grant execute on function public.yonetici_ilanlar(uuid) to authenticated;

-- Kendini yönetici yap (e-postanı yaz ve yalnızca bu satırı çalıştır):
-- insert into public.yoneticiler (user_id) select id from auth.users where email = 'SENIN_EPOSTAN' on conflict do nothing;
