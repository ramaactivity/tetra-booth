import "@sentry/electron/preload";
import type { TetraBridge } from "@tetra/platform-electron";
import { contextBridge, type IpcRendererEvent, ipcRenderer } from "electron";

const bridge: TetraBridge = {
  config: () => ipcRenderer.invoke("config"),
  health: () => ipcRenderer.invoke("health"),
  sessionDir: (id) => ipcRenderer.invoke("sessionDir", id),
  writeFile: (path, bytes) => ipcRenderer.invoke("writeFile", path, bytes),
  readFile: (path) => ipcRenderer.invoke("readFile", path),
  cameraCapture: (req) => ipcRenderer.invoke("cameraCapture", req),
  cameraStatus: () => ipcRenderer.invoke("cameraStatus"),
  liveViewStart: () => ipcRenderer.invoke("liveViewStart"),
  liveViewFrame: () => ipcRenderer.invoke("liveViewFrame"),
  liveViewStop: () => ipcRenderer.invoke("liveViewStop"),
  printSubmit: (job) => ipcRenderer.invoke("printSubmit", job),
  printReprint: (req) => ipcRenderer.invoke("printReprint", req),
  phaseChanged: (phase) => ipcRenderer.send("phaseChanged", phase),
  sessionStarted: (x) => ipcRenderer.invoke("sessionStarted", x),
  sessionCompleted: (x) => ipcRenderer.invoke("sessionCompleted", x),
  crewPinStatus: () => ipcRenderer.invoke("crewPinStatus"),
  crewVerify: (pin) => ipcRenderer.invoke("crewVerify", pin),
  crewSetPin: (pin) => ipcRenderer.invoke("crewSetPin", pin),
  crewLock: () => ipcRenderer.invoke("crewLock"),
  crewStatus: () => ipcRenderer.invoke("crewStatus"),
  crewResetPaper: (n) => ipcRenderer.invoke("crewResetPaper", n),
  crewFailedPrints: () => ipcRenderer.invoke("crewFailedPrints"),
  crewReprint: (id) => ipcRenderer.invoke("crewReprint", id),
  crewClearFailedPrints: () => ipcRenderer.invoke("crewClearFailedPrints"),
  crewExit: () => ipcRenderer.invoke("crewExit"),
  crewPrinterSettings: () => ipcRenderer.invoke("crewPrinterSettings"),
  crewAutoStart: () => ipcRenderer.invoke("crewAutoStart"),
  crewSetAutoStart: (on) => ipcRenderer.invoke("crewSetAutoStart", on),
  crewPair: (code) => ipcRenderer.invoke("crewPair", code),
  crewSyncEvents: () => ipcRenderer.invoke("crewSyncEvents"),
  crewRetryUploads: () => ipcRenderer.invoke("crewRetryUploads"),
  crewUploads: () => ipcRenderer.invoke("crewUploads"),
  crewRunState: (id) => ipcRenderer.invoke("crewRunState", id),
  crewEventRun: (id, a) => ipcRenderer.invoke("crewEventRun", id, a),
  crewRecap: (id) => ipcRenderer.invoke("crewRecap", id),
  crewOpenEventFolder: (id) => ipcRenderer.invoke("crewOpenEventFolder", id),
  crewOpenBackupFolder: () => ipcRenderer.invoke("crewOpenBackupFolder"),
  crewGalleryLink: (id) => ipcRenderer.invoke("crewGalleryLink", id),
  crewCloudSettings: (id, patch) => ipcRenderer.invoke("crewCloudSettings", id, patch),
  guestPrintsClaim: (id, paper) => ipcRenderer.invoke("guestPrintsClaim", id, paper),
  guestPrintsReport: (id, status, error) =>
    ipcRenderer.invoke("guestPrintsReport", id, status, error),
  crewEventSize: (id) => ipcRenderer.invoke("crewEventSize", id),
  crewOldSessions: () => ipcRenderer.invoke("crewOldSessions"),
  crewReupload: (id, a) => ipcRenderer.invoke("crewReupload", id, a),
  crewCheckUpdate: () => ipcRenderer.invoke("crewCheckUpdate"),
  crewDevice: () => ipcRenderer.invoke("crewDevice"),
  crewSaveDevice: (s) => ipcRenderer.invoke("crewSaveDevice", s),
  crewPrintShare: () => ipcRenderer.invoke("crewPrintShare"),
  crewFindHubs: () => ipcRenderer.invoke("crewFindHubs"),
  crewCheckHub: (url, key) => ipcRenderer.invoke("crewCheckHub", url, key),
  crewAllowFirewall: () => ipcRenderer.invoke("crewAllowFirewall"),
  printShareTone: (t) => ipcRenderer.invoke("printShareTone", t),
  crewCameraProps: () => ipcRenderer.invoke("crewCameraProps"),
  crewSetCameraProp: (n, v) => ipcRenderer.invoke("crewSetCameraProp", n, v),
  crewFocus: (step) => ipcRenderer.invoke("crewFocus", step),
  crewFocusAt: (x, y) => ipcRenderer.invoke("crewFocusAt", x, y),
  crewEventSettings: (id) => ipcRenderer.invoke("crewEventSettings", id),
  crewSetEventSettings: (id, o) => ipcRenderer.invoke("crewSetEventSettings", id, o),
  crewDesigns: (id) => ipcRenderer.invoke("crewDesigns", id),
  crewSaveDesign: (id, l, f) => ipcRenderer.invoke("crewSaveDesign", id, l, f),
  crewResetDesign: (id, l) => ipcRenderer.invoke("crewResetDesign", id, l),
  crewInstallUpdate: () => ipcRenderer.invoke("crewInstallUpdate"),
  crewRollback: () => ipcRenderer.invoke("crewRollback"),
  updateResult: () => ipcRenderer.invoke("updateResult"),
  crewOpenAdmin: (path) => ipcRenderer.invoke("crewOpenAdmin", path),
  printerAlert: () => ipcRenderer.invoke("printerAlert"),
  onPrinterAlert: (cb) => {
    const h = (_e: IpcRendererEvent, a: Parameters<typeof cb>[0]) => cb(a);
    ipcRenderer.on("printerAlert", h);
    return () => ipcRenderer.off("printerAlert", h);
  },
  onUpdateProgress: (cb) => {
    const h = (_e: IpcRendererEvent, p: Parameters<typeof cb>[0]) => cb(p);
    ipcRenderer.on("updateProgress", h);
    return () => ipcRenderer.off("updateProgress", h);
  },
  stageListen: (on) => ipcRenderer.invoke("stageListen", on),
  stageRename: (id, name) => ipcRenderer.invoke("stageRename", id, name),
  stageStatus: (ids) => ipcRenderer.invoke("stageStatus", ids),
  stageAllowFirewall: () => ipcRenderer.invoke("stageAllowFirewall"),
  stageHide: (id, idx) => ipcRenderer.invoke("stageHide", id, idx),
  stageAppend: (id, photoCount, assets) =>
    ipcRenderer.invoke("stageAppend", id, photoCount, assets),
  stageTvPublish: (st) => ipcRenderer.invoke("stageTvPublish", st),
  stageTvLast: () => ipcRenderer.invoke("stageTvLast"),
  stageTvStatus: () => ipcRenderer.invoke("stageTvStatus"),
  stageDisplayMode: (mode) => ipcRenderer.invoke("stageDisplayMode", mode),
  onStageTv: (cb) => {
    const h = (_e: IpcRendererEvent, st: unknown) => cb(st);
    ipcRenderer.on("stageTv", h);
    return () => ipcRenderer.off("stageTv", h);
  },
  onStageTvStatus: (cb) => {
    const h = (_e: IpcRendererEvent, on: boolean) => cb(on);
    ipcRenderer.on("stageTvStatus", h);
    return () => ipcRenderer.off("stageTvStatus", h);
  },
  onStageRemote: (cb) => {
    const h = (_e: IpcRendererEvent, m: Parameters<typeof cb>[0]) => cb(m);
    ipcRenderer.on("stageRemote", h);
    return () => ipcRenderer.off("stageRemote", h);
  },
  onStageShot: (cb) => {
    const h = (_e: IpcRendererEvent, s: Parameters<typeof cb>[0]) => cb(s);
    ipcRenderer.on("stageShot", h);
    return () => ipcRenderer.off("stageShot", h);
  },
  onPrintUpdated: (cb) => {
    const h = (_e: IpcRendererEvent, u: Parameters<typeof cb>[0]) => cb(u);
    ipcRenderer.on("printUpdated", h);
    return () => ipcRenderer.off("printUpdated", h);
  },
  eventsList: () => ipcRenderer.invoke("eventsList"),
  eventsActive: () => ipcRenderer.invoke("eventsActive"),
  eventsSetActive: (id) => ipcRenderer.invoke("eventsSetActive", id),
  eventsRecentPieces: (id, n, before) => ipcRenderer.invoke("eventsRecentPieces", id, n, before),
  eventsUnsent: () => ipcRenderer.invoke("eventsUnsent"),
  eventAsset: (e, a) => ipcRenderer.invoke("eventAsset", e, a),
  paymentCreate: (req) => ipcRenderer.invoke("paymentCreate", req),
  paymentStatus: (id) => ipcRenderer.invoke("paymentStatus", id),
  displayCheck: () => ipcRenderer.invoke("displayCheck"),
  displayFind: () => ipcRenderer.invoke("displayFind"),
  displayConnect: (url, key) => ipcRenderer.invoke("displayConnect", url, key),
  displayForget: () => ipcRenderer.invoke("displayForget"),
};

contextBridge.exposeInMainWorld("tetra", bridge);
