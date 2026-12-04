-- Simpan galeri klien ke Google Drive milik klien (DECISIONS #367, tahap 1). Satu baris = satu pengiriman ke satu
-- folder Drive; `done` = jumlah file yang sudah terkirim dari daftar aset yang diurutkan tetap (lib/drive.ts).
-- Hanya service role (route /api/drive/*); RLS aktif tanpa policy. Aditif: tabel baru, data lama tidak disentuh.
create table if not exists drive_backups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  error text,
  folder_id text not null,
  folder_url text not null,
  -- Subfolder yang sudah dibuat: {"Foto": "<id>", "Cetakan": "<id>", …}.
  folders jsonb not null default '{}'::jsonb,
  -- Token akses Google (berlaku ±1 jam), dihapus saat selesai/gagal. Tahap 2 (pengirim di VPS) butuh refresh token.
  access_token text,
  token_expires_at timestamptz,
  total int not null default 0,
  done int not null default 0,
  -- Kunci sederhana supaya dua tab/panggilan tidak mengirim file yang sama bersamaan.
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists drive_backups_event_idx on drive_backups (event_id, created_at desc);
alter table drive_backups enable row level security;
