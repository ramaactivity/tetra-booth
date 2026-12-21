import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { allowFirewall, firewallState } from "./firewall";

// Hanya di Windows dengan hak admin (runner GitHub windows-latest): memasang aturan seperti jendela izin Windows bila
// crew hanya mencentang "Private", lalu memastikan Backstage mendeteksi dan membukanya (#412).
const win = process.platform === "win32" && process.env.TETRA_FIREWALL_TEST === "1";
const ps = (c: string) => {
  try {
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", c], {
      stdio: "pipe",
    }).toString();
  } catch (e) {
    throw new Error(`${c}\n${(e as { stderr?: Buffer }).stderr?.toString() ?? e}`);
  }
};

describe.skipIf(!win)("firewall Windows sungguhan (#412)", () => {
  // Folder berspasi dan berapostrof: kutipan PowerShell harus tahan nama pengguna seperti "Rama's PC".
  const dir = join(realpathSync.native(mkdtempSync(join(tmpdir(), "tb fw "))), "Rama's app");
  mkdirSync(dir);
  const exe = join(dir, "Tetra Booth.exe");
  copyFileSync(process.execPath, exe);
  const lower = exe.toLowerCase().replaceAll("'", "''");
  const clean = () =>
    ps(
      `Get-NetFirewallApplicationFilter | Where-Object { $_.Program -ieq '${exe.replaceAll("'", "''")}' } | Get-NetFirewallRule | Remove-NetFirewallRule`,
    );
  afterAll(clean);

  it("izin Private saja → tertutup, Izinkan → terbuka", async () => {
    // Jendela izin Windows menulis path huruf kecil.
    for (const [a, p] of [
      ["Allow", "Private"],
      ["Block", "Public"],
    ])
      ps(
        `New-NetFirewallRule -DisplayName 'tb-uji ${a}' -Direction Inbound -Action ${a} -Profile ${p} -Program '${lower}' -Protocol TCP | Out-Null`,
      );
    expect(await firewallState(exe)).toBe("blocked");
    expect(await allowFirewall(exe)).toBe("ok");
    const rules = ps(
      `Get-NetFirewallRule -DisplayName 'Tetra Booth (jaringan lokal)' | Get-NetFirewallAddressFilter | Select-Object -ExpandProperty RemoteAddress`,
    );
    expect(rules.trim()).toBe("LocalSubnet");
    // Kedua kalinya tidak menumpuk aturan.
    expect(await allowFirewall(exe)).toBe("ok");
    expect(
      ps(`@(Get-NetFirewallRule -DisplayName 'Tetra Booth (jaringan lokal)').Count`).trim(),
    ).toBe("1");
  }, 120_000);
});
