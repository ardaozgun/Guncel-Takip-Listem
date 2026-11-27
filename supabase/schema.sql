-- KPSS İlan Defteri veritabanı şeması
-- Supabase > SQL Editor > New query: bu dosyanın tamamını yapıştırıp "Run" de.

create table if not exists public.ilanlar (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kurum           text not null,
  kadro           text not null,
  son_basvuru     date not null,
  baslangic       date,
  puan_turu       text,
  min_puan        numeric,
  kontenjan       integer,
  sehir           text,
  egitim          text,
  durum           text not null default 'takipte'
                  check (durum in ('takipte','basvurdum','sinav','kazandim','olmadi','vazgectim')),
  link            text,
  notlar          text,
  adimlar         jsonb not null default '[]'::jsonb,
  basvuru_tarihi  date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists ilanlar_user_son on public.ilanlar (user_id, son_basvuru);

create table if not exists public.puanlar (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- Satır güvenliği: herkes yalnızca kendi kayıtlarını görür ve değiştirir.
alter table public.ilanlar enable row level security;
alter table public.puanlar enable row level security;

drop policy if exists "kendi ilanlari" on public.ilanlar;
create policy "kendi ilanlari" on public.ilanlar
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "kendi puanlari" on public.puanlar;
create policy "kendi puanlari" on public.puanlar
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
