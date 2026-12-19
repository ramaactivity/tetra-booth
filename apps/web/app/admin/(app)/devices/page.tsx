import { BoothStatus, DeviceKind, newerVersion } from "@tetra/shared";
import { Laptop, ScrollText, Tablet, TriangleAlert } from "lucide-react";
import Link from "next/link";
import {
  BATTERY_LOW,
  CAMERA_KIND,
  DESK_TEXT,
  DISK_LOW_GB,
  PAPER_LOW,
  type Pill,
  PRINTER_TEXT,
  problems,
  TONE,
} from "@/lib/booth-health";
import { copy } from "@/lib/copy";
import { ago, isOnline } from "@/lib/format";
import { boothReleases, mingleRelease } from "@/lib/r2";
import { requireMember } from "@/lib/supabase/server";
import { unitLabels } from "@/lib/tetra-ops";
import {
  AddDevice,
  AutoRefresh,
  DeviceActions,
  PilotToggle,
  PromoteRelease,
  ReportButton,
} from "./PairPanel";

export const dynamic = "force-dynamic";

const REFRESH_S = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Device (desain v2 E5): pantauan kondisi tiap booth dari heartbeat (tiap 60 dtk), tambah booth & sambungkan laptop booth. */
export default async function DevicesPage() {
  const { db, orgId, role } = await requireMember();
  const canManage = role !== "crew";
  const t = copy.admin.devices;
  const now = Date.now();
  const [{ data: devices }, rel, mingleRel, { data: logs }] = await Promise.all([
    db
      .from("devices")
      .select(
        "id, name, short_code, app_version, last_seen_at, status, token_hash, pilot, kind, report_requested_at",
      )
      .eq("organization_id", orgId)
      .is("revoked_at", null),
    boothReleases().catch(() => null),
    mingleRelease().catch(() => null),
    // Ringkasan laporan jarak jauh (#410): laporan terakhir & jumlah error kiriman sendiri 24 jam per perangkat.
    db
      .from("device_logs")
      .select("device_id, kind, created_at")
      .eq("organization_id", orgId)
      .gte("created_at", new Date(now - 7 * 86_400_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  const lastReport = new Map<string, string>();
  const errors24h = new Map<string, number>();
  for (const l of logs ?? []) {
    if (l.kind === "report" && !lastReport.has(l.device_id))
      lastReport.set(l.device_id, l.created_at);
    if (l.kind === "error" && now - Date.parse(l.created_at) < 86_400_000)
      errors24h.set(l.device_id, (errors24h.get(l.device_id) ?? 0) + 1);
  }
  const rows = (devices ?? []).map((d) => {
    const st = BoothStatus.catch({}).parse(d.status);
    const online = isOnline(d.last_seen_at, now);
    const paired = !!d.token_hash;
    // Versi yang seharusnya didapat booth ini: pilot = rilis terbaru, lainnya = versi semua booth. Tablet Mingle
    // punya nomor versi sendiri (APK, 0.1.x): dibandingkan dengan rilis APK, bukan installer laptop.
    const target = d.kind === "mingle" ? mingleRel : d.pilot ? rel?.latest : rel?.general;
    const outdated =
      target && d.app_version && /^\d+\.\d+\.\d+$/.test(d.app_version)
        ? newerVersion(target.version, d.app_version)
        : false;
    return {
      d,
      st,
      online,
      paired,
      outdated,
      issues: problems(st, d.last_seen_at, now, paired, outdated),
    };
  });
  // Bermasalah dulu (terbanyak di atas), lalu kode booth.
  rows.sort(
    (a, b) =>
      b.issues.length - a.issues.length || a.d.short_code.localeCompare(b.d.short_code, "id"),
  );

  const ids = [
    ...new Set(rows.map((r) => r.st.activeEvent).filter((x): x is string => !!x && x !== "local")),
  ];
  const { data: events } = ids.length
    ? await db
        .from("events")
        .select("id, name, ops_project_id, ops_sync, paper:bundle->config->layout->paper")
        .eq("organization_id", orgId)
        .in("id", ids)
    : { data: [] };
  // Dua laptop acara multi-unit sama-sama "Outing IT 2026": tambahkan "Unit N · ukuran" (#268).
  const units = unitLabels(events ?? []);
  const eventName = (st: BoothStatus) =>
    ([
      events?.find((e) => e.id === st.activeEvent)?.name,
      st.activeEvent && units.get(st.activeEvent),
    ]
      .filter(Boolean)
      .join(" · ") ||
      st.activeEventName) ??
    (!st.activeEvent || st.activeEvent === "local"
      ? "Belum dipilih"
      : UUID.test(st.activeEvent)
        ? "Event tidak ditemukan"
        : st.activeEvent);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-extrabold tracking-[-0.03em]">Booth</h1>
          <p className="mt-1 text-[13px] text-text-2">
            Diperbarui otomatis tiap {REFRESH_S} dtk
            {rel?.latest && rel.general
              ? ` · ${t.releases(rel.latest.version, rel.general.version)}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-3">
          {role === "owner" &&
            rel?.latest &&
            rel.general &&
            newerVersion(rel.latest.version, rel.general.version) && (
              <PromoteRelease version={rel.latest.version} />
            )}
          {canManage && <AddDevice />}
        </div>
      </div>
      <AutoRefresh seconds={REFRESH_S} />
      {rows.length === 0 && (
        <section
          data-testid="devices-empty"
          className="flex flex-col gap-5 rounded-[18px] border-[1.5px] border-dashed border-ink bg-white px-6 py-6"
        >
          <div>
            <h2 className="text-xl font-extrabold tracking-[-0.02em]">{t.emptyTitle}</h2>
            <p className="mt-1 text-sm text-text-2">{t.emptyBody}</p>
          </div>
          <ol className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {t.emptySteps.map(([title, body], i) => (
              <li
                key={title}
                className="flex gap-3 rounded-[14px] border-[1.5px] border-ink bg-paper px-4 py-3.5"
              >
                <span className="flex size-8 flex-none items-center justify-center rounded-full border-[1.5px] border-ink bg-butter text-sm font-extrabold">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-sm font-extrabold">{title}</h3>
                  <p className="mt-1 text-[13px] leading-normal text-text-3">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ d, st, online, paired, outdated, issues }) => {
          const under = issues.length
            ? "var(--coral)"
            : online
              ? "var(--mint-soft)"
              : "var(--neutral)";
          const cam = st.camera;
          const camera: Pill = !cam
            ? { text: "—", tone: "off" }
            : cam.connected === null
              ? { text: cam.model ?? CAMERA_KIND[cam.kind] ?? cam.kind, tone: "off" }
              : {
                  detail: cam.model ?? CAMERA_KIND[cam.kind],
                  text: cam.connected ? "Terhubung" : "Tidak terhubung",
                  tone: cam.connected ? "ok" : "bad",
                };
          const pr = st.printer;
          const printer: Pill =
            !pr || pr.status === "unknown"
              ? { text: pr?.name ?? "—", tone: "off" }
              : {
                  detail: pr.name,
                  text: PRINTER_TEXT[pr.status] ?? pr.status,
                  tone: pr.status === "ready" ? "ok" : "bad",
                };
          const paperLow = !!st.paper && st.paper.remaining <= PAPER_LOW;
          const desk: Pill = !st.desk
            ? { text: "—", tone: "off" }
            : {
                detail: st.desk.name,
                text: DESK_TEXT[st.desk.state],
                tone: st.desk.state === "ok" ? "ok" : st.desk.pending ? "bad" : "off",
              };
          const bat = st.battery;
          const battery: string | Pill = !bat
            ? "—"
            : {
                text: `${bat.pct}%${bat.charging ? " · dicas" : ""}`,
                tone: !bat.charging && bat.pct < BATTERY_LOW ? "bad" : "ok",
              };
          // Tablet Mingle mencetak lewat laptop printer: baris printer/kertas diganti meja cetak & baterai.
          const kindRows: [string, string | Pill][] =
            d.kind === "mingle"
              ? [
                  ["Meja cetak", desk],
                  ["Antrean cetak", st.desk ? `${st.desk.pending} lembar` : "—"],
                  ["Baterai", battery],
                ]
              : [
                  ["Printer", printer],
                  [
                    "Kertas",
                    st.paper
                      ? `${st.paper.remaining} / ${st.paper.capacity}${paperLow ? " · menipis" : ""}`
                      : "—",
                  ],
                  ["Cetak gagal", st.failedPrints === undefined ? "—" : String(st.failedPrints)],
                ];
          const reported = lastReport.get(d.id);
          const errs = errors24h.get(d.id) ?? 0;
          return (
            <article
              key={d.id}
              data-testid="device-card"
              style={{ ["--under" as string]: under }}
              className="layered flex flex-col overflow-hidden rounded-[18px] border-[1.5px] border-ink bg-white [--lb:1.5px] [--lx:5px]"
            >
              <div className="flex items-start justify-between gap-2.5 px-[18px] py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex size-[42px] flex-none items-center justify-center rounded-[11px] border-[1.5px] border-ink"
                    style={{ background: under }}
                  >
                    {d.kind === "mingle" ? (
                      <Tablet aria-hidden className="size-5" strokeWidth={2} />
                    ) : (
                      <Laptop aria-hidden className="size-5" strokeWidth={2} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-extrabold">
                      {d.name}{" "}
                      <span className="font-mono text-xs font-normal text-text-2">
                        {d.short_code}
                      </span>
                    </div>
                    <div className="mt-[3px] font-mono text-[11px] text-text-2">
                      {d.app_version ? `v${d.app_version}` : "versi belum diketahui"}
                      {outdated ? " (lama)" : ""}
                    </div>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border-[1.5px] border-ink px-[9px] py-[3px] text-[11px] font-bold whitespace-nowrap ${online ? "bg-mint-soft" : issues.length ? "bg-coral" : "bg-neutral"}`}
                >
                  {online && <span aria-hidden className="size-1.5 rounded-full bg-ink" />}
                  {online
                    ? "Online"
                    : paired
                      ? `Offline · ${ago(d.last_seen_at, now)}`
                      : t.notConnected}
                </span>
              </div>
              <div className="mx-[18px] rounded-[11px] border-[1.5px] border-dashed border-ink px-3 py-[9px] text-[13px]">
                <span className="text-text-2">Event · </span>
                <b>{eventName(st)}</b>
              </div>
              <dl className="flex flex-col px-[18px] py-3 text-[13px]">
                {(
                  [
                    ["Kamera", camera],
                    ...kindRows,
                    [
                      "Upload tertunda",
                      st.uploadPending === undefined
                        ? "—"
                        : `${st.uploadPending} ${d.kind === "mingle" ? "sesi" : "file"}`,
                    ],
                    ["Disk kosong", st.diskFreeGb === undefined ? "—" : `${st.diskFreeGb} GB`],
                    ["Terakhir terlihat", ago(d.last_seen_at, now)],
                  ] as [string, string | Pill][]
                ).map(([k, v]) => (
                  <div
                    key={k}
                    className="flex items-center justify-between gap-3 border-b border-dashed border-line-soft py-1.5 last:border-0"
                  >
                    <dt className="flex-none text-text-2">{k}</dt>
                    <dd className="flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 text-right font-semibold">
                      {typeof v === "string" ? (
                        v
                      ) : v.tone === "off" ? (
                        v.text
                      ) : (
                        <>
                          {v.detail && <span className="min-w-0 break-words">{v.detail}</span>}
                          <span
                            className={`rounded-full border-[1.5px] border-ink px-2 py-px text-xs font-bold whitespace-nowrap ${TONE[v.tone]}`}
                          >
                            {v.text}
                          </span>
                        </>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              {issues.length > 0 && (
                <ul
                  data-testid="device-issues"
                  className="mx-[18px] mb-3 flex flex-col gap-1 rounded-[11px] border-[1.5px] border-ink bg-peach px-3 py-[9px] text-xs font-bold"
                >
                  {issues.map((t) => (
                    <li key={t} className="flex items-start gap-1.5 break-words">
                      <TriangleAlert
                        aria-hidden
                        className="mt-px size-3.5 flex-none"
                        strokeWidth={2}
                      />
                      {t}
                    </li>
                  ))}
                </ul>
              )}
              {paired && (
                <div
                  data-testid="device-report"
                  className="mx-[18px] mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[11px] border-[1.5px] border-dashed border-ink px-3 py-2 text-[13px]"
                >
                  <span className="min-w-0">
                    <Link
                      href={`/admin/devices/${d.id}/log`}
                      className="inline-flex items-center gap-1.5 font-extrabold underline-offset-2 hover:underline"
                    >
                      <ScrollText aria-hidden className="size-4" strokeWidth={2} />
                      {t.report.view}
                    </Link>
                    <span className="block text-xs text-text-2">
                      {d.report_requested_at
                        ? online
                          ? t.report.waitingHint
                          : t.report.waitingOffline
                        : reported
                          ? t.report.last(ago(reported, now))
                          : t.report.never}
                    </span>
                    {errs > 0 && (
                      <span className="block text-xs font-bold text-coral-strong">
                        {t.report.errors(errs)}
                      </span>
                    )}
                  </span>
                  {canManage && <ReportButton id={d.id} waiting={!!d.report_requested_at} />}
                </div>
              )}
              {canManage && (
                <div className="mx-[18px] mb-3 flex items-center justify-between gap-3 rounded-[11px] border-[1.5px] border-dashed border-ink px-3 py-2 text-[13px]">
                  <span className="min-w-0">
                    <b>{t.pilot}</b>
                    <span className="block text-xs text-text-2">{t.pilotHint}</span>
                  </span>
                  <PilotToggle id={d.id} on={d.pilot} />
                </div>
              )}
              {canManage && (
                <DeviceActions
                  id={d.id}
                  name={d.name}
                  kind={DeviceKind.catch("booth").parse(d.kind)}
                  paired={paired}
                />
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
