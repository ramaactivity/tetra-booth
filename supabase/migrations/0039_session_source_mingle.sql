-- Tetra Mingle MG4 (DECISIONS #335): sesi dari tablet Mingle. Aditif: daftar nilai diperluas, data lama tetap valid.
alter table sessions drop constraint if exists sessions_source_check;
alter table sessions add constraint sessions_source_check
  check (source in ('booth', 'stage', 'guest', 'mingle'));
