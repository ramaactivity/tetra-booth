-- Simpan ke Drive: folder klien tetap dipakai setelah galeri berakhir (DECISIONS #371). `shared_at` = folder dibagikan
-- "siapa pun dengan link bisa melihat" (klien diberi tahu di tombolnya); `files` = {session_id: file_id Drive} untuk
-- cetakan (atau foto pertama) tiap sesi, supaya scan QR di cetakan setelah purge diarahkan ke foto sesinya di Drive.
-- Aditif: kolom baru, data lama tidak disentuh.
alter table drive_backups add column if not exists shared_at timestamptz;
alter table drive_backups add column if not exists files jsonb not null default '{}'::jsonb;
