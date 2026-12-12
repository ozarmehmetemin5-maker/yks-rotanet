import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ download: vi.fn(), signed: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { storage: { from: () => ({ download: mocks.download, createSignedUrls: mocks.signed }) } },
}));
import { signPaths } from "@/lib/storage";

beforeEach(() => {
  vi.stubGlobal("URL", { createObjectURL: vi.fn(), revokeObjectURL: vi.fn() });
});
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("image access links", () => {
  it("uses current access checks and local URLs, never bearer links", async () => {
    vi.mocked(URL.createObjectURL).mockReturnValue("blob:local-image");
    mocks.download.mockResolvedValue({ data: new Blob(["image"]), error: null });
    const urls = await signPaths(["owner/question/image.png", "owner/question/image.png"]);
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(urls.get("owner/question/image.png")).toBe("blob:local-image");
    expect(mocks.signed).not.toHaveBeenCalled();
  });

  it("rechecks access and stops returning an image after withdrawal", async () => {
    vi.mocked(URL.createObjectURL).mockReturnValue("blob:previous-image");
    mocks.download.mockResolvedValueOnce({ data: new Blob(["image"]), error: null });
    expect((await signPaths(["owner/question/image.png"])).size).toBe(1);
    mocks.download.mockResolvedValueOnce({ data: null, error: { message: "Access denied" } });
    expect((await signPaths(["owner/question/image.png"])).size).toBe(0);
    expect(mocks.download).toHaveBeenCalledTimes(2);
  });

  it("preserves external avatars without issuing storage links", async () => {
    const url = "https://example.com/avatar.png";
    expect((await signPaths([url, null, undefined])).get(url)).toBe(url);
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.signed).not.toHaveBeenCalled();
  });
});