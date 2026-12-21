import { execFile } from "node:child_process";

/**
 * Firewall Windows untuk jaringan lokal (#412). Saat Tetra Booth pertama kali membuka port, Windows bertanya sekali dan
 * yang tercentang biasanya hanya "Private": Windows lalu memasang aturan Block untuk jaringan Public. WiFi venue dan
 * hotspot HP hampir selalu dianggap Public, jadi tablet Mingle / booth lain tidak bisa mengirim cetakan (Sentul 19 Des).
 * Di sini: baca aturan inbound untuk exe ini (tanpa admin), dan perbaikan sekali ketuk dari Backstage (minta izin
 * admin lewat UAC): hapus aturan Block exe ini, pasang Allow semua profil yang hanya menerima perangkat di subnet sama.
 */
export type FirewallState = "ok" | "blocked";
export type FirewallRule = { a: string; p: string };

const RULE = "Tetra Booth (jaringan lokal)";
/** Uji otomatis (e2e Linux/Mac): "blocked" → Backstage menampilkan tombol Izinkan, yang membalas "ok". */
let fake = process.env.TETRA_FAKE_FIREWALL as FirewallState | undefined;
const q = (s: string) => `'${s.replaceAll("'", "''")}'`;
const filters = (exe: string) =>
  `$f = Get-NetFirewallApplicationFilter | Where-Object { [Environment]::ExpandEnvironmentVariables($_.Program) -ieq ${q(exe)} }`;

const ps = (script: string, ms: number) =>
  new Promise<string>((ok, no) =>
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { timeout: ms, windowsHide: true },
      (e, out, err) => (e ? no(new Error(err.trim() || e.message)) : ok(out)),
    ),
  );

/** Aturan Block menang atas Allow; tanpa Allow yang mencakup Public pun berarti tertutup di WiFi venue. */
export function judge(rules: FirewallRule[]): FirewallState {
  const pub = (p: string) => p === "Any" || p.split(/,\s*/).includes("Public");
  if (rules.some((r) => r.a === "Block" && pub(r.p))) return "blocked";
  return rules.some((r) => r.a === "Allow" && pub(r.p)) ? "ok" : "blocked";
}

/** null = bukan Windows. Melempar kalau PowerShell gagal (dicatat pemanggil, Backstage tidak menampilkan apa-apa). */
export async function firewallState(exe = process.execPath): Promise<FirewallState | null> {
  if (fake) return fake;
  if (process.platform !== "win32") return null;
  const out = await ps(
    `${filters(exe)}; $r = @($f | Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.Enabled -eq 'True' } | ForEach-Object { @{ a = [string]$_.Action; p = [string]$_.Profile } }); ConvertTo-Json -InputObject $r -Compress`,
    30_000,
  );
  return judge(JSON.parse(out.trim() || "[]") as FirewallRule[]);
}

/** Keadaan terakhir (halaman Printer Backstage & setup Photo Stage); null = bukan Windows / belum dicek. */
let last: FirewallState | null = null;
export const lastFirewall = () => last;

/** Cek & ingat saat laptop jadi pusat printer atau laptop stage. Gagal = dicatat, tidak ada peringatan. */
export const checkFirewall = () =>
  firewallState().then(
    (s) => {
      last = s;
      if (s === "blocked")
        console.warn(
          "[firewall] Tetra Booth tertutup untuk WiFi Public: tablet/HP/booth lain tidak bisa tersambung",
        );
    },
    (e: unknown) =>
      console.error(`[firewall] tidak bisa dicek: ${e instanceof Error ? e.message : e}`),
  );

/** Perbaiki dengan izin admin (jendela UAC "Yes"). Balas keadaan sesudahnya; batal/gagal = tetap "blocked". */
export async function allowFirewall(exe = process.execPath): Promise<FirewallState | null> {
  if (fake) {
    fake = "ok";
    last = fake;
    return fake;
  }
  if (process.platform !== "win32") return null;
  const fix = [
    "$ErrorActionPreference = 'Stop'",
    filters(exe),
    "$f | Get-NetFirewallRule | Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' } | Remove-NetFirewallRule",
    `Get-NetFirewallRule -DisplayName ${q(RULE)} -ErrorAction SilentlyContinue | Remove-NetFirewallRule`,
    `New-NetFirewallRule -DisplayName ${q(RULE)} -Direction Inbound -Action Allow -Program ${q(exe)} -Profile Any -RemoteAddress LocalSubnet | Out-Null`,
  ].join("; ");
  const b64 = Buffer.from(fix, "utf16le").toString("base64");
  await ps(
    `$p = Start-Process -FilePath powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -EncodedCommand ${b64}'; exit $p.ExitCode`,
    120_000,
  ).catch(() => {}); // UAC ditolak / skrip gagal: keadaan sesudahnya yang dilaporkan.
  last = await firewallState(exe);
  return last;
}
