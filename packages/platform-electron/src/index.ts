import {
  type BoothCamera,
  type BoothPlatform,
  type BoothStorage,
  createSimulatedCamera,
  createWebcamCamera,
  type FocusStep,
  type SessionAsset,
  type StageDisplayMode,
  type StageTvState,
  withMirroredPhotos,
} from "@tetra/booth-core";
import type { BoothConfig, TetraBridge } from "./bridge";

export type { BoothConfig, TetraBridge } from "./bridge";

/**
 * Kamera di Camera Service (hot folder M7, Canon EDSDK Fase 1b): capture lewat main → WebSocket.
 * Tanpa live view (hot folder) layar countdown menampilkan ajakan melihat ke kamera. Dengan `cfg.liveView`
 * (Canon) frame JPEG diambil berulang lewat main, satu permintaan pada satu waktu.
 */
const LIVE_VIEW_IDLE_MS = 60_000;
type OnFrame = Parameters<BoothCamera["startLiveView"]>[0];

const serviceCamera = (
  bridge: TetraBridge,
  liveView: boolean,
  /**
   * Canon EDSDK: nyalakan lagi EVF tepat setelah jepret (selama layar preview). 60D butuh ±1,5 s sampai frame
   * pertama, jadi tanpa ini separuh countdown 3 dtk berikutnya tanpa gambar. Jepret tetap dengan EVF mati: jepret
   * dengan EVF nyala memakai AF Live yang lambat (preview 5,3 s vs 1,9 s) dan gagal AF di tempat gelap (W-034).
   */
  rewarmAfterCapture = false,
): BoothCamera => {
  let run = 0;
  // Live view DSLR butuh 1–2 s untuk mulai; tetap nyala di antara foto satu sesi, mati setelah idle.
  let hide: ReturnType<typeof setTimeout> | undefined;
  const warm = () => {
    if (!liveView) return;
    clearTimeout(hide);
    void bridge.liveViewStart().catch(() => {});
    hide = setTimeout(() => void bridge.liveViewStop().catch(() => {}), LIVE_VIEW_IDLE_MS);
  };
  // Layar live view yang sedang terbuka (startLiveView tanpa stopLiveView), untuk disambung lagi sesudah jepret.
  let active: OnFrame | null = null;
  const pull = async (onFrame: OnFrame) => {
    clearTimeout(hide);
    const me = ++run;
    await bridge.liveViewStart();
    void (async () => {
      while (me === run) {
        const bytes = await bridge.liveViewFrame().catch(() => null);
        if (me !== run) break;
        // Gagal → tunggu lebih lama; kosong = belum ada frame baru → cek lagi 40 ms (maks ±25 permintaan/s).
        if (!bytes || bytes.length === 0) {
          await new Promise((r) => setTimeout(r, bytes ? 40 : 300));
          continue;
        }
        const bmp = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" })).catch(
          () => null,
        );
        if (!bmp) continue;
        if (me === run) onFrame({ source: bmp, width: bmp.width, height: bmp.height });
        bmp.close();
      }
    })();
  };
  return {
    warm,
    startLiveView: async (onFrame) => {
      if (!liveView) return;
      active = onFrame;
      await pull(onFrame);
    },
    stopLiveView: async () => {
      if (!liveView) return;
      active = null;
      run++;
      clearTimeout(hide);
      hide = setTimeout(() => void bridge.liveViewStop().catch(() => {}), LIVE_VIEW_IDLE_MS);
    },
    // Live view dimatikan dulu: di 700D, jepret saat live view terus dibaca kadang membuat file tidak terkirim
    // ("EOS capture end" tanpa file) lalu kamera macet (W-031, 2026-09-25). Sesudah jepret, layar live view yang
    // masih terbuka (antar foto sejak #254) disambung lagi; dulu loop frame berhenti → gambar beku mulai foto 2.
    capture: async (req) => {
      if (!liveView) return bridge.cameraCapture(req);
      const resume = active;
      run++;
      clearTimeout(hide);
      await bridge.liveViewStop().catch(() => {});
      await new Promise((r) => setTimeout(r, 300));
      if (!rewarmAfterCapture) return bridge.cameraCapture(req);
      try {
        return await bridge.cameraCapture(req);
      } finally {
        if (resume && resume === active) void pull(resume).catch(() => {});
        else warm();
      }
    },
    reconnect: async () => {
      const s = await bridge.cameraStatus();
      if (!s.connected) throw new Error("kamera Camera Service belum terhubung");
    },
  };
};

/** Adapter BoothPlatform untuk Electron; berbicara ke main lewat `window.tetra`. */
export const createElectronPlatform = (bridge: TetraBridge, cfg: BoothConfig): BoothPlatform => {
  const storage: BoothStorage = {
    sessionDir: (id) => bridge.sessionDir(id),
    writeFile: (path, bytes) => bridge.writeFile(path, bytes),
    readFile: (path) => bridge.readFile(path),
  };
  const camera =
    cfg.camera === "simulated"
      ? createSimulatedCamera(storage)
      : cfg.camera === "hotfolder" ||
          cfg.camera === "canon" ||
          cfg.camera === "sony" ||
          cfg.camera === "lumix" ||
          cfg.camera === "nikon"
        ? serviceCamera(bridge, !!cfg.liveView, cfg.camera !== "hotfolder")
        : createWebcamCamera(storage, cfg.webcamId);
  return {
    camera: cfg.mirrorPhoto ? withMirroredPhotos(camera, storage) : camera,
    mirrorLiveView: cfg.mirrorLiveView ?? true,
    printer: {
      submit: (job) => bridge.printSubmit(job),
      reprint: (req) => bridge.printReprint(req),
    },
    storage,
    db: {
      sessionStarted: (x) => bridge.sessionStarted(x),
      sessionCompleted: (x) => bridge.sessionCompleted(x),
    },
    crew: {
      pinStatus: () => bridge.crewPinStatus(),
      verifyPin: (pin) => bridge.crewVerify(pin),
      setPin: (pin) => bridge.crewSetPin(pin),
      lock: () => bridge.crewLock(),
      status: () => bridge.crewStatus(),
      resetPaper: (n) => bridge.crewResetPaper(n),
      failedPrints: () => bridge.crewFailedPrints(),
      reprint: (id) => bridge.crewReprint(id),
      clearFailedPrints: () => bridge.crewClearFailedPrints(),
      exit: () => bridge.crewExit(),
      printerSettings: () => bridge.crewPrinterSettings(),
      autoStart: () => bridge.crewAutoStart(),
      setAutoStart: (on) => bridge.crewSetAutoStart(on),
      pair: (code) => bridge.crewPair(code),
      syncEvents: () => bridge.crewSyncEvents(),
      retryUploads: () => bridge.crewRetryUploads(),
      uploads: () => bridge.crewUploads(),
      runState: (id) => bridge.crewRunState(id),
      eventRun: (id, a) => bridge.crewEventRun(id, a),
      recap: (id) => bridge.crewRecap(id),
      openEventFolder: (id) => bridge.crewOpenEventFolder(id),
      openBackupFolder: () => bridge.crewOpenBackupFolder(),
      eventSize: (id) => bridge.crewEventSize(id),
      galleryLink: (id) => bridge.crewGalleryLink(id),
      cloudSettings: (id, patch) => bridge.crewCloudSettings(id, patch),
      oldSessions: () => bridge.crewOldSessions(),
      reupload: (id, a) => bridge.crewReupload(id, a),
      checkUpdate: () => bridge.crewCheckUpdate(),
      device: () => bridge.crewDevice(),
      saveDevice: (s) => bridge.crewSaveDevice(s),
      cameraProps: () => bridge.crewCameraProps(),
      setCameraProp: (n, v) => bridge.crewSetCameraProp(n, v),
      eventSettings: (id) => bridge.crewEventSettings(id),
      setEventSettings: (id, o) => bridge.crewSetEventSettings(id, o),
      designs: (id) => bridge.crewDesigns(id),
      saveDesign: (id, l, f) => bridge.crewSaveDesign(id, l, f),
      resetDesign: (id, l) => bridge.crewResetDesign(id, l),
      ...(cfg.liveView ? { focus: (s: FocusStep) => bridge.crewFocus(s) } : {}),
      ...(cfg.camera === "canon" || cfg.camera === "sony"
        ? { focusAt: (x: number, y: number) => bridge.crewFocusAt(x, y) }
        : {}),
      // Sony: tap to focus hanya bodi v3 (A7 IV dst.), ditanyakan ke kamera yang sedang tersambung (#171).
      ...(cfg.camera === "sony"
        ? {
            canFocusAt: () =>
              bridge.cameraStatus().then(
                (s) => !!s.tapFocus,
                () => false,
              ),
          }
        : {}),
      installUpdate: () => bridge.crewInstallUpdate(),
      rollback: () => bridge.crewRollback(),
      onUpdateProgress: (cb) => bridge.onUpdateProgress(cb),
      updateResult: () => bridge.updateResult(),
      openAdmin: (path) => bridge.crewOpenAdmin(path),
      printerAlert: () => bridge.printerAlert(),
      onPrinterAlert: (cb) => bridge.onPrinterAlert(cb),
      onPrintUpdated: (cb) => bridge.onPrintUpdated(cb),
      printShare: () => bridge.crewPrintShare(),
      allowFirewall: () => bridge.crewAllowFirewall(),
      findHubs: () => bridge.crewFindHubs(),
      checkHub: (url, key) => bridge.crewCheckHub(url, key),
    },
    printShareTone: (t) => bridge.printShareTone(t),
    events: {
      list: () => bridge.eventsList(),
      active: () => bridge.eventsActive(),
      setActive: (id) => bridge.eventsSetActive(id),
      asset: (e, a) => bridge.eventAsset(e, a),
      recentPieces: (e, n, before) => bridge.eventsRecentPieces(e, n, before),
      unsent: () => bridge.eventsUnsent(),
    },
    payments: {
      create: (req) => bridge.paymentCreate(req),
      status: (id) => bridge.paymentStatus(id),
    },
    health: () => bridge.health(),
    phaseChanged: (phase) => bridge.phaseChanged(phase),
    printStation: cfg.role === "print",
    // Cetak tamu Guest Cam (#223): booth & laptop stage (cetak 4R) sama-sama bisa mencetak.
    guestPrints: {
      claim: (id, paper) => bridge.guestPrintsClaim(id, paper),
      report: (id, status, error) => bridge.guestPrintsReport(id, status, error),
    },
    ...(cfg.role === "display"
      ? {
          display: {
            check: () => bridge.displayCheck(),
            find: () => bridge.displayFind(),
            connect: (url: string, key: string) => bridge.displayConnect(url, key),
            forget: () => bridge.displayForget(),
          },
        }
      : {}),
    ...(cfg.role === "stage"
      ? {
          stage: {
            listen: (on: boolean) => bridge.stageListen(on),
            onShot: (cb: Parameters<TetraBridge["onStageShot"]>[0]) => bridge.onStageShot(cb),
            onRemote: (cb: Parameters<TetraBridge["onStageRemote"]>[0]) => bridge.onStageRemote(cb),
            rename: (id: string, name: string | null) => bridge.stageRename(id, name),
            status: (ids: string[]) => bridge.stageStatus(ids),
            allowFirewall: () => bridge.stageAllowFirewall(),
            hide: (id: string, idx: number[]) => bridge.stageHide(id, idx),
            append: (id: string, photoCount: number, assets: SessionAsset[]) =>
              bridge.stageAppend(id, photoCount, assets),
            tv: {
              publish: (st: StageTvState) => void bridge.stageTvPublish(st),
              last: () => bridge.stageTvLast() as Promise<StageTvState | null>,
              onState: (cb: (st: StageTvState) => void) =>
                bridge.onStageTv((st) => cb(st as StageTvState)),
              connected: () => bridge.stageTvStatus(),
              displayMode: (m: StageDisplayMode) => bridge.stageDisplayMode(m),
              onConnected: (cb: (on: boolean) => void) => bridge.onStageTvStatus(cb),
            },
          },
        }
      : {}),
  };
};
