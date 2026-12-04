import type { LucideIcon } from "lucide-react";

/** Info acara di kepala galeri (tanggal, lokasi, jumlah sesi): baris berikon tanpa kotak (Rama 4 Des: deskripsi 4/10). */
export function MetaList({
  items,
}: {
  items: { icon: LucideIcon; text: string; testId?: string }[];
}) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map(({ icon: Icon, text, testId }) => (
        <li
          key={text}
          className="flex items-start gap-2.5 text-[15px] leading-6 text-graphite md:text-[16px]"
        >
          <Icon
            size={18}
            strokeWidth={1.75}
            className="mt-[3px] flex-none text-sage-deep"
            aria-hidden
          />
          <span data-testid={testId}>{text}</span>
        </li>
      ))}
    </ul>
  );
}
