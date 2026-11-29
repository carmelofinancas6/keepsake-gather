import { describe, expect, it, vi } from "vitest";
import { isAcceptedMedia, isHeicFile, mediaMimeType, mediaStoragePaths } from "@/lib/media-format";
import { uploadOriginalFileWithProgress } from "@/lib/album";
import { prepareMediaPreview } from "@/lib/heic-preview";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
const convert = vi.fn();
vi.mock("heic-to/csp", () => ({ heicTo: (...args: unknown[]) => convert(...args) }));

describe("HEIC originals and separate previews", () => {
  it.each(["IMG_0693 (3).HEIC", "IMG_0693 (4).HEIF"])("accepts %s with an empty or generic MIME type", (name) => {
    for (const type of ["", "application/octet-stream"]) {
      expect(isAcceptedMedia({ name, type })).toBe(true);
      expect(isHeicFile({ name, type })).toBe(true);
    }
  });

  it("recognizes HEIC/HEIF MIME types and rejects unrelated files", () => {
    expect(isHeicFile({ name: "photo", type: "image/heic-sequence" })).toBe(true);
    expect(mediaMimeType({ name: "photo.HEIC", type: "" })).toBe("image/heic");
    expect(mediaMimeType({ name: "photo.HEIF", type: "application/octet-stream" })).toBe("image/heif");
    expect(isAcceptedMedia({ name: "report.pdf", type: "application/pdf" })).toBe(false);
  });

  it("uploads the unchanged HEIC File with the correct content type", async () => {
    const original = new File([new Uint8Array([0, 255, 4, 128])], "IMG_0693.HEIC");
    const send = vi.fn();
    const header = vi.fn();
    class FakeXHR {
      upload = {};
      status = 200;
      onload?: () => void;
      open() {}
      setRequestHeader = header;
      send(body: unknown) { send(body); this.onload?.(); }
    }
    vi.stubGlobal("XMLHttpRequest", FakeXHR);
    try {
      await uploadOriginalFileWithProgress({ eventId: "event", file: original, onProgress: () => {} });
      expect(send).toHaveBeenCalledWith(original);
      expect(send.mock.calls[0]?.[0]).toBe(original);
      expect(header).toHaveBeenCalledWith("Content-Type", "image/heic");
    } finally { vi.unstubAllGlobals(); }
  });

  it("creates a JPEG display copy without replacing the original", async () => {
    const original = new File(["original HEIC bytes"], "photo.heic");
    convert.mockResolvedValue(new Blob(["preview JPEG bytes"], { type: "image/jpeg" }));
    vi.stubGlobal("URL", { createObjectURL: () => "blob:preview", revokeObjectURL: vi.fn() });
    class FakeImage {
      naturalWidth = 4032;
      naturalHeight = 3024;
      onload?: () => void;
      set src(_value: string) { this.onload?.(); }
    }
    vi.stubGlobal("Image", FakeImage);
    try {
      const result = await prepareMediaPreview(original);
      expect(convert).toHaveBeenCalledWith({ blob: original, type: "image/jpeg", quality: 0.9 });
      expect(result.preview).not.toBe(original);
      expect(result.preview?.type).toBe("image/jpeg");
      expect(original.name).toBe("photo.heic");
      expect(original.size).toBe(19);
      expect(result.metadata.width).toBe(4032);
      expect(result.metadata.height).toBe(3024);
    } finally { vi.unstubAllGlobals(); }
  });

  it("includes both files for HEIC deletion but only the original for ordinary photos", () => {
    expect(mediaStoragePaths("event/photo.HEIC")).toEqual(["event/photo.HEIC", "event/photo.HEIC.preview.jpg"]);
    expect(mediaStoragePaths("event/photo", "image/heif")).toEqual(["event/photo", "event/photo.preview.jpg"]);
    expect(mediaStoragePaths("event/photo.jpg")).toEqual(["event/photo.jpg"]);
  });
});