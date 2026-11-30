import { copy } from "../copy";

/**
 * Momen strip (mockup v4 06, #342): setelah foto terakhir, strip tersusun tampil sendirian ±2,5 detik tanpa tombol,
 * lalu lanjut sendiri ke cek foto. Strip belum siap (render) = tetap tenang, tanpa kotak kosong.
 */
export function StripReveal({ url }: { url: string | null }) {
  return (
    <main className="relative flex h-full w-full items-center bg-canvas px-36 text-graphite portrait:flex-col portrait:justify-center portrait:gap-12">
      <div className="max-w-[760px] flex-1">
        <h1 className="text-[128px] leading-[0.98] font-semibold tracking-[-0.045em]">
          {copy.reveal.title}
        </h1>
        <p className="mt-6 text-[32px] text-graphite-2">{copy.reveal.sub}</p>
      </div>
      {/* Panel menempel margin 40 (kerangka layar kertas v4). */}
      <div className="absolute top-10 right-10 bottom-10 flex w-[760px] items-center justify-center rounded-[40px] bg-sage p-10 portrait:static portrait:h-[55%] portrait:w-full">
        {url && (
          <img
            src={url}
            alt=""
            className="max-h-full max-w-full animate-[rise_700ms_var(--ease-soft)_both] rounded-md bg-print shadow-float"
          />
        )}
      </div>
    </main>
  );
}
