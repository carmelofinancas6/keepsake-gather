import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { buildAlbumZipBlob, formatDuration, formatFileSize, normalizeEventSlug, uploadOriginalFileWithProgress } from "@/lib/album";
import { collectAllPages } from "@/lib/album-queries";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));

describe("album utilities", () => {
  it("normalizes accented event titles into clean URL slugs", () => {
    expect(normalizeEventSlug("Casamento João & Maria 2026!")).toBe("casamento-joao-maria-2026");
    expect(normalizeEventSlug("  Aniversário da Sofia  ")).toBe("aniversario-da-sofia");
  });

  it("formats original media file sizes accurately", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });

  it("formats video duration into mm:ss", () => {
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(0)).toBe("");
    expect(formatDuration(null)).toBe("");
    expect(formatDuration(59.9)).toBe("1:00");
  });

  it("uploads the exact original File without compression and reports byte progress", async () => {
    const original = new File([new Uint8Array([0, 255, 34, 170])], "original.png", { type: "image/png" });
    const sent: unknown[] = [];
    class FakeXHR {
      upload: { onprogress?: (event: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
      status = 200;
      onload?: () => void;
      open() {}
      setRequestHeader() {}
      send(body: unknown) {
        sent.push(body);
        this.upload.onprogress?.({ lengthComputable: true, loaded: 2, total: 4 });
        this.onload?.();
      }
    }
    vi.stubGlobal("XMLHttpRequest", FakeXHR);
    const progress: number[] = [];
    try {
      await uploadOriginalFileWithProgress({ eventId: "event", file: original, onProgress: (value) => progress.push(value) });
      expect(sent).toEqual([original]);
      expect(sent[0]).toBe(original);
      expect(progress).toEqual([50, 100]);
    } finally { vi.unstubAllGlobals(); }
  });

  it("includes every page so complete-album downloads do not stop at 200 or 1000 media", async () => {
    const all = Array.from({ length: 1201 }, (_, id) => ({ id }));
    const result = await collectAllPages(async (from, to) => ({ data: all.slice(from, to + 1), error: null }));
    expect(result).toHaveLength(1201);
    expect(result.at(-1)?.id).toBe(1200);
  });

  it("stores every original byte in ZIP with unique names for duplicate filenames", async () => {
    const first = new Uint8Array([1, 2, 255, 0]);
    const second = new Uint8Array([34, 35, 36]);
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, blob: async () => first }).mockResolvedValueOnce({ ok: true, blob: async () => second });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const output = await buildAlbumZipBlob([{ signedUrl: "one", original_filename: "photo.png" }, { signedUrl: "two", original_filename: "photo.png" }]);
      const bytes = await new Promise<ArrayBuffer>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => { if (reader.result instanceof ArrayBuffer) resolve(reader.result); else reject(new Error("Invalid result")); }; reader.readAsArrayBuffer(output); });
      const zip = await JSZip.loadAsync(bytes);
      expect(await zip.file("001-photo.png")?.async("uint8array")).toEqual(first);
      expect(await zip.file("002-photo.png")?.async("uint8array")).toEqual(second);
    } finally { vi.unstubAllGlobals(); }
  });
});