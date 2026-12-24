-- Looproom v2 migration: 私人 Library + 指定 Project 分享
-- 在現有 Supabase 專案的 SQL Editor 執行一次；不會刪除既有 tracks 或 Storage 檔案。

create extension if not exists pgcrypto;

-- 將既有音檔 bucket 改為 private。舊版 tracks（owner_id 為 NULL）仍可透過舊連結播放；
-- 新上傳的檔案必須位於登入者自己的 UID 資料夾。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('loop-audio', 'loop-audio', false, 104857600,
        array['audio/wav','audio/x-wav','audio/wave','application/octet-stream'])
on conflict (id) do update set
  public = false,
  file_size_limit = 104857600,
  allowed_mime_types = array['audio/wav','audio/x-wav','audio/wave','application/octet-stream'];

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  is_shared boolean not null default false,
  share_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tracks add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.tracks add column if not exists project_id uuid references public.projects(id) on delete cascade;

-- 舊版匿名建立的 tracks 保持 owner_id/project_id = NULL；新資料一律必須有擁有者及 Project。
alter table public.projects enable row level security;
alter table public.tracks enable row level security;

revoke all on public.projects from anon, authenticated;
revoke all on public.tracks from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.tracks to authenticated;
grant select on public.projects to anon;
grant select on public.tracks to anon;

-- 移除舊版公開政策（若存在）。
drop policy if exists "Anyone can read shared tracks" on public.tracks;
drop policy if exists "Anyone can create tracks" on public.tracks;
drop policy if exists "Anyone can read loop audio" on storage.objects;
drop policy if exists "Anyone can upload loop audio" on storage.objects;

-- Projects：擁有者可完整管理；訪客只能看到已開啟分享的 Project。
drop policy if exists "Project owner manages projects" on public.projects;
create policy "Project owner manages projects" on public.projects
for all to authenticated
using (owner_id = auth.uid())
with check (owner_id = auth.uid());

drop policy if exists "Public can view shared projects" on public.projects;
create policy "Public can view shared projects" on public.projects
for select to anon, authenticated
using (is_shared = true);

-- Tracks：擁有者可管理；匿名訪客只能讀取已分享 Project 內的音軌；
-- 舊版 owner_id IS NULL 的音軌維持舊分享連結可用。
drop policy if exists "Track owner manages tracks" on public.tracks;
create policy "Track owner manages tracks" on public.tracks
for all to authenticated
using (owner_id = auth.uid())
with check (
  owner_id = auth.uid()
  and project_id is not null
  and exists (select 1 from public.projects p where p.id = project_id and p.owner_id = auth.uid())
);

drop policy if exists "Public can read shared or legacy tracks" on public.tracks;
create policy "Public can read shared or legacy tracks" on public.tracks
for select to anon, authenticated
using (
  owner_id is null
  or exists (select 1 from public.projects p where p.id = project_id and p.is_shared = true)
);

-- Storage：新檔案路徑為 <auth.uid()>/<uuid>.wav；只能由該使用者上傳、刪除。
drop policy if exists "Owner uploads own loop audio" on storage.objects;
create policy "Owner uploads own loop audio" on storage.objects
for insert to authenticated
with check (bucket_id = 'loop-audio' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Owner updates own loop audio" on storage.objects;
create policy "Owner updates own loop audio" on storage.objects
for update to authenticated
using (bucket_id = 'loop-audio' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'loop-audio' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Owner deletes own loop audio" on storage.objects;
create policy "Owner deletes own loop audio" on storage.objects
for delete to authenticated
using (bucket_id = 'loop-audio' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Public reads shared or legacy loop audio" on storage.objects;
create policy "Public reads shared or legacy loop audio" on storage.objects
for select to anon, authenticated
using (
  bucket_id = 'loop-audio'
  and exists (
    select 1 from public.tracks t
    left join public.projects p on p.id = t.project_id
    where t.storage_path = storage.objects.name
      and (t.owner_id is null or p.is_shared = true)
  )
);

-- 私人擁有者讀取自己的音檔。
drop policy if exists "Owner reads own loop audio" on storage.objects;
create policy "Owner reads own loop audio" on storage.objects
for select to authenticated
using (bucket_id = 'loop-audio' and (storage.foldername(name))[1] = auth.uid()::text);

-- 舊版匿名音軌保留為 legacy 分享項目；不要直接填入 owner_id，
-- 因為舊 Storage 路徑並非 UID 資料夾，必須先搬移檔案再遷移資料列。
