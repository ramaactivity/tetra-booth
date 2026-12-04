-- Simpan ke Google Drive tahap 2 (DECISIONS #370): refresh token Google (terenkripsi AES-GCM di server, lib/drive.ts)
-- supaya pengiriman jalan terus walau halaman galeri ditutup — hermes memanggil /api/drive/run tiap menit.
-- Dihapus (dan dicabut di Google) saat pengiriman selesai/gagal. Aditif: kolom nullable baru.
alter table drive_backups add column if not exists refresh_token text;
