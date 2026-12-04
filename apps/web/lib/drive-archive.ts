import "./server-only";
import { createServiceClient } from "./supabase/service";

export type DriveArchive = {
  folderUrl: string;
  /** Cetakan (atau foto pertama) sesi yang diminta di Drive; null = sesi itu belum/tidak terkirim. */
  fileUrl: string | null;
  status: string;
  done: number;
  total: number;
};

/**
 * Folder Google Drive klien yang dibagikan lewat link (#371) — dipakai setelah galeri berakhir (scan QR, link klien)
 * dan oleh owner di dashboard. Hanya folder ber-`shared_at`: folder lama (sebelum #371) tidak terbuka untuk orang lain.
 */
export async function driveArchive(
  eventId: string,
  sessionId?: string,
): Promise<DriveArchive | null> {
  const { data, error } = await createServiceClient()
    .from("drive_backups")
    .select("folder_url, files, status, done, total")
    .eq("event_id", eventId)
    .not("shared_at", "is", null)
    .gt("done", 0)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const id = sessionId ? (data.files as Record<string, string>)[sessionId] : undefined;
  return {
    folderUrl: data.folder_url,
    fileUrl: id ? `https://drive.google.com/file/d/${id}/view` : null,
    status: data.status,
    done: data.done,
    total: data.total,
  };
}
