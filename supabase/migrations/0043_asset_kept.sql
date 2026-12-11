-- Foto pilihan yang tetap disimpan setelah masa galeri berakhir (DECISIONS #379, Rama 11 Des 2026): 5–15 foto per
-- acara dipilih lewat Ops (Studio Konten / jaring pengaman Ops), dilewati cron purge, tetap tampil di galeri klien
-- yang sudah berakhir. Kosong = ikut dihapus saat purge seperti biasa.
alter table assets add column if not exists kept_at timestamptz;
create index if not exists assets_kept_idx on assets (session_id) where kept_at is not null;
