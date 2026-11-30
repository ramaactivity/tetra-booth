-- Tetra Mingle MG2 (docs/mingle/03-ARSITEKTUR §4, DECISIONS #332). Aditif saja: kolom baru boleh kosong
-- dengan default, data lama tidak diubah. NULL dibaca sebagai 'booth'.
-- kind: booth laptop, tablet Mingle, atau meja cetak (Air Station, MG5).
alter table devices add column if not exists kind text default 'booth';
alter table devices drop constraint if exists devices_kind_check;
alter table devices add constraint devices_kind_check check (kind in ('booth', 'mingle', 'station'));
-- Nomor pendek untuk mengambil cetakan Mingle di meja cetak, mis. M-127 (diisi tablet, MG3).
alter table sessions add column if not exists pickup_code text;
