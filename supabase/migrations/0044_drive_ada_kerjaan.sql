-- Gerbang pemicu Simpan ke Drive (DECISIONS #370, Rama 12 Des 2026): cron hermes dulu mengetuk /api/drive/run tiap
-- menit (1.440 pemanggilan Vercel/hari) walau hampir tidak pernah ada kiriman. Sekarang hermes bertanya ke fungsi ini
-- dulu dan hanya mengetuk Vercel kalau jawabannya true. Hanya mengembalikan boolean (tanpa data/token), jadi aman
-- dipanggil dengan anon key. Kondisi = filter driveRunAll() di apps/web/lib/drive.ts; ubah keduanya bersamaan.
create or replace function drive_ada_kerjaan()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from drive_backups
    where status = 'running'
      and refresh_token is not null
      and (locked_until is null or locked_until < now())
  );
$$;
revoke all on function drive_ada_kerjaan() from public;
grant execute on function drive_ada_kerjaan() to anon, authenticated, service_role;
