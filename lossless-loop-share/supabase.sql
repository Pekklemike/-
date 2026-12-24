-- 在 Supabase SQL Editor 執行一次。
-- 本範例是「任何人可上傳、任何持有分享連結的人可播放」的公開模式。
-- 注意：公開 bucket 代表檔案可被任何取得公開 URL 的人讀取。

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('loop-audio', 'loop-audio', true, 104857600, array['audio/wav','audio/x-wav','audio/wave','application/octet-stream'])
on conflict (id) do update set
  public = true,
  file_size_limit = 104857600,
  allowed_mime_types = array['audio/wav','audio/x-wav','audio/wave','application/octet-stream'];

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  storage_path text not null unique,
  duration_seconds double precision not null default 0,
  file_size_bytes bigint not null default 0,
  created_at timestamptz not null default now()
);

alter table public.tracks enable row level security;

drop policy if exists "Anyone can read shared tracks" on public.tracks;
create policy "Anyone can read shared tracks"
on public.tracks for select
to anon, authenticated
using (true);

drop policy if exists "Anyone can create tracks" on public.tracks;
create policy "Anyone can create tracks"
on public.tracks for insert
to anon, authenticated
with check (
  char_length(title) between 1 and 120
  and file_size_bytes > 0
  and file_size_bytes <= 104857600
);

drop policy if exists "Anyone can upload loop audio" on storage.objects;
create policy "Anyone can upload loop audio"
on storage.objects for insert
to anon, authenticated
with check (bucket_id = 'loop-audio');

drop policy if exists "Anyone can read loop audio" on storage.objects;
create policy "Anyone can read loop audio"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'loop-audio');
