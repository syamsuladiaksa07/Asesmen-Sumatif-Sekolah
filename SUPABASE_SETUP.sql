-- Jalankan sekali di Supabase > SQL Editor > New query.
-- Tabel ini menyimpan seluruh data aplikasi ujian dalam satu dokumen JSON.

create table if not exists public.exam_app_state (
  id bigint primary key,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.exam_app_state enable row level security;

-- Browser/siswa tidak boleh membaca atau mengubah database secara langsung.
revoke all on table public.exam_app_state from anon, authenticated;

-- Server Vercel menggunakan SERVICE_ROLE_KEY untuk membaca/menyimpan data.
grant all on table public.exam_app_state to service_role;

-- Membuat satu baris awal jika belum ada.
insert into public.exam_app_state (id, state)
values (1, '{}'::jsonb)
on conflict (id) do nothing;
