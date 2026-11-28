// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { DocumentTabs } from "./documentTabs";

test("a new library tab has a Brazilian Portuguese accessible name even on an English system", () => {
  const root = document.createElement("div");
  const tabs = new DocumentTabs(root);
  tabs.library();
  expect(root.querySelector("iframe")?.title).toBe("Biblioteca");
});

test("closing an edited document asks in the active language and keeps it open on cancel", async () => {
  const root = document.createElement("div");
  const tabs = new DocumentTabs(root);
  const key = tabs.open([{ kind: "sample", name: "English.pdf" }]);
  tabs.markDirty(key, true);
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  try {
    await tabs.close(key);
    expect(confirm).toHaveBeenCalledWith("Fechar “English.pdf” e descartar as alterações não salvas?");
    expect(tabs.all[0].dirty).toBe(true);
  } finally { confirm.mockRestore(); }
});
