-- Laporan jarak jauh (DECISIONS #410, acara Sentul 19 Des 2026): laptop & tablet menyimpan log di perangkat dan baru
-- mengirimnya saat diminta dari admin ("Minta laporan") atau saat ada error serius. Tidak ada panggilan baru:
-- permintaan & kiriman menumpang heartbeat 60 dtk yang sudah ada.
alter table devices add column if not exists report_requested_at timestamptz;

create table if not exists device_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references organizations(id),
  device_id uuid not null references devices(id) on delete cascade,
  -- report = diminta admin (log terakhir lengkap); error = dikirim sendiri oleh perangkat.
  kind text not null check (kind in ('report', 'error')),
  lines text[] not null,
  app_version text,
  created_at timestamptz not null default now()
);
create index if not exists device_logs_device_created on device_logs (device_id, created_at desc);

-- Hanya dibaca anggota organisasi; ditulis lewat API booth (service role). Disimpan 7 hari (dihapus oleh API).
alter table device_logs enable row level security;
create policy read on device_logs for select using (is_member(organization_id));
