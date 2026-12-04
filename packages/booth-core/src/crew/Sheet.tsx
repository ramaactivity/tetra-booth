import { Button } from "@tetra/ui";
import type { ReactNode } from "react";
import { copy } from "../copy";

/** Lembar dialog mode crew (tinggi mengikuti Stage, bukan jendela). */
export function Sheet({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-graphite/30">
      <div className="flex max-h-[90%] w-[760px] flex-col gap-6 rounded-[28px] border-2 border-hairline bg-surface p-10">
        <h2 className="text-[40px] font-semibold tracking-[-0.02em]">{title}</h2>
        {children}
        <Button
          variant="plain"
          className="h-[92px] shrink-0 rounded-full text-2xl"
          onClick={onClose}
        >
          {copy.crew.cancel}
        </Button>
      </div>
    </div>
  );
}
