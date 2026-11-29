import { describe, expect, it } from "vitest";
import { formatDuration, formatFileSize, normalizeEventSlug } from "@/lib/album";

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
  });
});