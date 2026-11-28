-- Telegram bildirimleri için tablolar
-- Supabase > SQL Editor > New query: bu dosyanın tamamını yapıştırıp "Run" de.

-- Her üyenin Telegram bağlantısı. Üye yalnızca kendi satırını görür;
-- chat_id'yi yalnızca sunucu (bot) yazabilir, üye değiştiremez.
create table if not exists public.telegram (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  kod         text unique,            -- sitede üretilen tek seferlik bağlantı kodu
  chat_id     bigint,                 -- bot tarafından yazılır
  ad          text,                   -- Telegram'daki ad (bilgi için)
  bagli_tarih timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.telegram enable row level security;
drop policy if exists "kendi telegram satiri" on public.telegram;
create policy "kendi telegram satiri" on public.telegram
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
revoke all on public.telegram from anon, authenticated;
grant select, delete on public.telegram to authenticated;
grant insert (user_id, kod), update (user_id, kod) on public.telegram to authenticated;

-- Aynı hatırlatmanın iki kez gitmemesi için gönderim kaydı (yalnızca sunucu kullanır)
create table if not exists public.telegram_bildirim (
  ilan_id  uuid not null references public.ilanlar(id) on delete cascade,
  tur      text not null,             -- acilis | uc_gun | son_gun
  gun      date not null,
  gonderim timestamptz not null default now(),
  primary key (ilan_id, tur, gun)
);
alter table public.telegram_bildirim enable row level security;
revoke all on public.telegram_bildirim from anon, authenticated;
