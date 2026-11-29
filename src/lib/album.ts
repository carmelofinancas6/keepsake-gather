import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";
import { mediaMimeType } from "@/lib/media-format";

const GUEST_TOKEN_KEY = "lume_guest_token";
const GUEST_NAME_KEY = "lume_guest_name";

export async function hashGuestToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function getOrCreateGuestToken(): string {
  if (typeof window === "undefined") return "";
  const existing = window.localStorage.getItem(GUEST_TOKEN_KEY);
  if (existing && existing.length > 0) return existing;
  const token =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  window.localStorage.setItem(GUEST_TOKEN_KEY, token);
  return token;
}

export function getSavedGuestName(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(GUEST_NAME_KEY)?.trim() ?? "";
}

export function saveGuestName(name: string): string {
  const clean = name.trim();
  if (typeof window !== "undefined" && clean.length > 0) {
    window.localStorage.setItem(GUEST_NAME_KEY, clean);
  }
  return clean;
}

export function normalizeEventSlug(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function generateEventSlug(title: string): string {
  const base = normalizeEventSlug(title) || "evento";
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base}-${suffix}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function formatEventDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) return dateStr;
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export interface MediaMetadata {
  mediaType: "image" | "video";
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
}

/** Reads original dimensions/duration without modifying or recompressing file bytes. */
export async function extractMediaMetadata(file: File): Promise<MediaMetadata> {
  const isVideo = file.type.startsWith("video/");
  const objectUrl = URL.createObjectURL(file);
  try {
    if (isVideo) {
      const meta = await new Promise<{ width: number; height: number; duration: number }>(
        (resolve, reject) => {
          const video = document.createElement("video");
          video.preload = "metadata";
          video.onloadedmetadata = () =>
            resolve({
              width: video.videoWidth || 0,
              height: video.videoHeight || 0,
              duration: Number.isFinite(video.duration) ? video.duration : 0,
            });
          video.onerror = () => reject(new Error("video metadata failed"));
          video.src = objectUrl;
        },
      );
      return {
        mediaType: "video",
        width: meta.width > 0 ? meta.width : null,
        height: meta.height > 0 ? meta.height : null,
        durationSeconds: meta.duration > 0 ? Number(meta.duration.toFixed(1)) : null,
      };
    }

    const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error("image metadata failed"));
      img.src = objectUrl;
    });
    return {
      mediaType: "image",
      width: dims.width > 0 ? dims.width : null,
      height: dims.height > 0 ? dims.height : null,
      durationSeconds: null,
    };
  } catch {
    return {
      mediaType: isVideo ? "video" : "image",
      width: null,
      height: null,
      durationSeconds: null,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Uploads original uncompressed File bytes via XHR so we get real byte-level progress. */
export async function uploadOriginalFileWithProgress(params: {
  eventId: string;
  file: File;
  onProgress: (percent: number) => void;
}): Promise<{ storagePath: string }> {
  const { eventId, file, onProgress } = params;
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const uid =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  const storagePath = `${eventId}/${Date.now()}-${uid}-${safeName}`;

  const baseUrl = import.meta.env["VITE_SUPABASE_URL"] as string;
  const anonKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string;
  const { data: sessionData } = await supabase.auth.getSession();
  const bearer = sessionData.session?.access_token;

  const encodedPath = storagePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const url = `${baseUrl}/storage/v1/object/event-media/${encodedPath}`;

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url, true);
    xhr.setRequestHeader("apikey", anonKey);
    if (bearer) {
      xhr.setRequestHeader("Authorization", `Bearer ${bearer}`);
    }
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("Content-Type", mediaMimeType(file));

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        let message = `Falha no envio (${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
          if (parsed.message) message = parsed.message;
          else if (parsed.error) message = parsed.error;
        } catch {
          // ignore non-JSON body
        }
        reject(new Error(message));
      }
    };
    xhr.onerror = () => reject(new Error("Erro de rede durante o envio do arquivo."));
    xhr.send(file);
  });

  return { storagePath };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}

export async function downloadOriginalMedia(signedUrl: string, filename: string): Promise<void> {
  const res = await fetch(signedUrl);
  if (!res.ok) throw new Error("Não foi possível baixar o arquivo original.");
  const blob = await res.blob();
  await deliverFile(blob, filename);
}

export async function buildAlbumZipBlob(
  items: Array<{ signedUrl: string; original_filename: string }>,
  onProgress?: (completed: number, total: number) => void,
): Promise<Blob> {
  const zip = new JSZip();
  const total = items.length;
  for (let i = 0; i < total; i++) {
    const item = items[i];
    if (!item || !item.signedUrl) throw new Error("Original indisponível. Atualize o álbum e tente novamente.");
    const res = await fetch(item.signedUrl);
    if (!res.ok) throw new Error("Não foi possível baixar todos os originais. Tente novamente.");
    const blob = await res.blob();
    const prefix = String(i + 1).padStart(3, "0");
    zip.file(`${prefix}-${item.original_filename}`, blob);
    onProgress?.(i + 1, total);
  }
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}