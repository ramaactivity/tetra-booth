import { Stage } from "@tetra/booth-core";
import { kv } from "@tetra/platform-capacitor";
import { PairResponse } from "@tetra/shared";
import { useEffect, useState } from "react";
import { copy } from "./copy";
import { Events } from "./screens/Events";
import { Pair as PairScreen } from "./screens/Pair";
import { MINGLE_CANVAS, TopBar } from "./ui";

/** Alur Mingle sebagai state machine eksplisit (konvensi CLAUDE.md). MG3 menambah kamera, live view, hasil. */
type Screen =
  | { name: "boot" }
  | { name: "pair" }
  | { name: "events"; device: PairResponse }
  | { name: "camera"; device: PairResponse; eventName: string };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "boot" });

  useEffect(() => {
    void (async () => {
      const saved = PairResponse.safeParse(JSON.parse((await kv.get("device")) ?? "null"));
      setScreen(saved.success ? { name: "events", device: saved.data } : { name: "pair" });
    })();
  }, []);

  return (
    <Stage design={MINGLE_CANVAS}>
      {screen.name === "pair" && (
        <PairScreen onPaired={(device) => setScreen({ name: "events", device })} />
      )}
      {screen.name === "events" && (
        <Events
          device={screen.device}
          onUse={async (e) => {
            await kv.set("activeEvent", e.id);
            setScreen({ name: "camera", device: screen.device, eventName: e.name });
          }}
        />
      )}
      {screen.name === "camera" && (
        // ponytail: layar penanda sampai M03 Sambungkan kamera dibangun di MG3.
        <section className="absolute inset-0 bg-paper" data-screen="camera">
          <TopBar step={2} device={screen.device.name} />
          <div className="absolute top-[200px] left-14 w-[680px]">
            <p className="text-[17px] font-bold text-text-2">{screen.eventName}</p>
            <h1 className="mt-2 text-[52px] font-extrabold tracking-[-0.04em]">
              {copy.next.title}
            </h1>
            <p className="mt-4 text-[19px] font-medium text-text-2">{copy.next.soon}</p>
            <button
              type="button"
              onClick={() => setScreen({ name: "events", device: screen.device })}
              className="layered mt-8 h-16 rounded-[20px] border-[2.5px] border-ink bg-white px-6 text-[19px] font-extrabold [--lx:6px]"
            >
              {copy.next.back}
            </button>
          </div>
        </section>
      )}
    </Stage>
  );
}
