import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { copy } from "../copy";
import { CrewHotspot, useCrewKeys } from "../crew/CrewEntry";

/** Kartu tenang di tengah layar dengan spinner (v4: permukaan lembut, tanpa garis tinta). */
function Card({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex w-[1180px] max-w-[calc(100%-96px)] flex-col items-center gap-8 rounded-[40px] bg-surface p-[72px] text-center shadow-soft">
      <div className="size-[120px] animate-spin rounded-full border-[8px] border-hairline border-t-sage-deep" />
      {children}
    </div>
  );
}

const title =
  "text-[84px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance text-graphite";

/** Layar satu kalimat (menyusun strip). */
export function Message({ children }: { children: ReactNode }) {
  return (
    <main className="flex h-full w-full items-center justify-center bg-canvas">
      <Card>
        <h1 className={title}>{children}</h1>
      </Card>
    </main>
  );
}

/** Setelah sekian percobaan, nomor percobaan tidak ditampilkan lagi (angka ratusan hanya membuat tamu cemas). */
export const SHOW_ATTEMPTS = 10;

/**
 * Kamera bermasalah, sambung ulang otomatis (A10). Tanpa kode error. Crew selalu bisa masuk dari sini (#170):
 * ketuk pojok kanan atas 5× atau Ctrl+Shift+M, sama seperti layar awal.
 */
export function CameraError({
  attempt,
  onCrew,
  afHint = false,
}: {
  attempt: number;
  /** Jepret terakhir gagal karena kamera sibuk/tidak menjawab: saran AF → MF untuk crew. */
  afHint?: boolean;
  onCrew?: ((intent?: "exit") => void) | undefined;
}) {
  useCrewKeys(onCrew);
  return (
    <main className="relative flex h-full w-full flex-col items-center justify-center gap-7 overflow-hidden bg-canvas">
      <Card>
        <h1 className={title}>{copy.camera.preparing}</h1>
        <p className="text-[32px] text-graphite-2">
          {copy.camera.retrying}{" "}
          {attempt > 0 && attempt <= SHOW_ATTEMPTS && (
            <span className="font-mono">{copy.camera.attempt(attempt)}</span>
          )}
        </p>
        <p className="flex items-center gap-4 rounded-full bg-sage py-4 pr-9 pl-5 text-[32px] font-medium text-graphite">
          <span className="grid size-12 place-items-center rounded-full bg-sage-deep text-white">
            <Check size={26} strokeWidth={2.5} />
          </span>
          {copy.camera.safe}
        </p>
      </Card>
      {afHint && (
        <div
          data-testid="camera-af-hint"
          className="relative w-[1180px] max-w-[calc(100%-96px)] rounded-[40px] bg-blush-soft px-10 py-6 text-[24px] text-graphite"
        >
          <p className="font-semibold">{copy.camera.afTitle}</p>
          <ol className="mt-1.5 list-decimal pl-8 text-graphite-2">
            {copy.camera.afSteps.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        </div>
      )}
      <p
        data-testid="camera-help"
        className={`absolute right-10 bottom-12 font-medium ${attempt > SHOW_ATTEMPTS ? "rounded-full bg-cream px-8 py-3 text-[32px] text-graphite" : "text-[24px] text-graphite-2"}`}
      >
        {copy.camera.help}
      </p>
      <CrewHotspot onCrew={onCrew} />
    </main>
  );
}
