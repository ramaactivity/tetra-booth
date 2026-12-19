import { BoothStatus } from "@tetra/shared";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { problems } from "@/lib/booth-health";
import { copy } from "@/lib/copy";
import { ago, isOnline } from "@/lib/format";
import { requireMember } from "@/lib/supabase/server";
import { AutoRefresh, CopyLog, ReportButton } from "../../PairPanel";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WIB = { timeZone: "Asia/Jakarta" } as const;
const when = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    ...WIB,
  }).format(new Date(iso));
const clock = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  ...WIB,
});
/** Baris log "2026-12-19T12:00:00.000Z WARN pesan" → jam WIB + tingkat + pesan; baris lain tampil apa adanya. */
function parseLine(l: string) {
  const m = /^(\d{4}-\d\d-\d\dT[\d:.]+Z) (.*)$/.exec(l);
  const at = m?.[1] ? new Date(m[1]) : null;
  const rest = m?.[2] ?? l;
  const level = /^(R-)?ERROR\b/.test(rest) ? "error" : /^(R-)?WARN\b/.test(rest) ? "warn" : "info";
  return {
    time: at && !Number.isNaN(at.getTime()) ? clock.format(at) : "",
    text: rest,
    level,
  };
}
const LEVEL = { error: "text-coral-strong font-bold", warn: "text-text", info: "text-text-2" };

/** Log satu perangkat (#410): laporan yang diminta admin & error yang dikirim sendiri, 7 hari terakhir. */
export default async function DeviceLogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { db, orgId, role } = await requireMember();
  const t = copy.admin.devices;
  const [{ data: d }, { data: logs }] = await Promise.all([
    db
      .from("devices")
      .select("id, name, short_code, kind, app_version, last_seen_at, status, report_requested_at")
      .eq("organization_id", orgId)
      .eq("id", id)
      .maybeSingle(),
    db
      .from("device_logs")
      .select("id, kind, lines, app_version, created_at")
      .eq("organization_id", orgId)
      .eq("device_id", id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  if (!d) notFound();
  const now = Date.now();
  const online = isOnline(d.last_seen_at, now);
  const st = BoothStatus.catch({}).parse(d.status);
  const issues = problems(st, d.last_seen_at, now, true, false);
  const waiting = !!d.report_requested_at;

  return (
    <>
      {/* Menunggu laporan: muat ulang lebih sering supaya laporan langsung tampil begitu masuk. */}
      <AutoRefresh seconds={waiting ? 5 : 30} />
      <Link
        href="/admin/devices"
        className="inline-flex items-center gap-1.5 text-[13px] font-bold text-text-2 hover:text-text"
      >
        <ArrowLeft aria-hidden className="size-4" strokeWidth={2} />
        {t.log.back}
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] font-extrabold tracking-[-0.03em]">
            {t.log.title(d.name)}{" "}
            <span className="font-mono text-sm font-normal text-text-2">{d.short_code}</span>
          </h1>
          <p className="mt-1 text-[13px] text-text-2">
            {online ? "Online" : `Offline · terakhir terlihat ${ago(d.last_seen_at, now)}`}
            {d.app_version ? ` · v${d.app_version}` : ""} · {t.log.sub}
          </p>
          {waiting && (
            <p className="mt-1 text-[13px] font-bold">
              {online ? t.report.waitingHint : t.report.waitingOffline}
            </p>
          )}
        </div>
        {role !== "crew" && <ReportButton id={d.id} waiting={waiting} />}
      </div>

      {issues.length > 0 && (
        <section className="mt-5 rounded-[14px] border-[1.5px] border-ink bg-peach px-4 py-3">
          <h2 className="text-sm font-extrabold">{t.log.now}</h2>
          <ul className="mt-1.5 flex flex-col gap-1 text-[13px] font-bold">
            {issues.map((x) => (
              <li key={x} className="flex items-start gap-1.5 break-words">
                <TriangleAlert aria-hidden className="mt-0.5 size-3.5 flex-none" strokeWidth={2} />
                {x}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(logs ?? []).length === 0 && (
        <p
          data-testid="device-log-empty"
          className="mt-5 rounded-[14px] border-[1.5px] border-dashed border-ink bg-white px-4 py-4 text-sm text-text-2"
        >
          {t.log.empty}
        </p>
      )}

      <div className="mt-5 flex flex-col gap-4">
        {(logs ?? []).map((l) => {
          const lines = l.lines.map(parseLine);
          return (
            <section
              key={l.id}
              data-testid="device-log"
              className="overflow-hidden rounded-[14px] border-[1.5px] border-ink bg-white"
            >
              <header className="flex flex-wrap items-center justify-between gap-2 border-b-[1.5px] border-ink px-4 py-2.5">
                <div className="min-w-0 text-[13px]">
                  <b className={l.kind === "error" ? "text-coral-strong" : ""}>
                    {t.log.kind[l.kind] ?? l.kind}
                  </b>
                  <span className="text-text-2">
                    {" "}
                    · {when(l.created_at)} · {t.log.lines(l.lines.length)}
                    {l.app_version ? ` · v${l.app_version}` : ""}
                  </span>
                </div>
                {l.lines.length > 0 && <CopyLog text={l.lines.join("\n")} />}
              </header>
              {lines.length === 0 ? (
                <p className="px-4 py-3 text-[13px] text-text-2">{t.log.emptyLines}</p>
              ) : (
                <ol className="max-h-[480px] overflow-auto px-4 py-2 font-mono text-xs leading-relaxed">
                  {lines.map((x, i) => (
                    <li
                      // Baris log tidak unik dan tidak berubah urutan: indeks aman sebagai key.
                      // biome-ignore lint/suspicious/noArrayIndexKey: daftar statis
                      key={i}
                      className={`grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 ${LEVEL[x.level as keyof typeof LEVEL]}`}
                    >
                      <span className="text-text-3 tabular-nums">{x.time}</span>
                      <span className="break-words whitespace-pre-wrap">{x.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
