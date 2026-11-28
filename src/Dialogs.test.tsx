// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vitest";
import { InfoDialog } from "./Dialogs";
import { setLocale, type Locale } from "./i18n";
import type { PDFDocumentProxy } from "./pdf";

test("formats the same PDF creation date and dimensions in the chosen language while preserving its title", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const pdf = {
    numPages: 1,
    getMetadata: async () => ({ info: { Title: "Library", CreationDate: "D:202403191645" } }),
    getPage: async () => ({ view: [0, 0, 612, 792] }),
  } as unknown as PDFDocumentProxy;
  const host = document.createElement("div");
  const root = createRoot(host);
  const date = new Date(2024, 2, 19, 16, 45);
  const options = { dateStyle: "medium", timeStyle: "short" } as const;
  const rows = async (language: Locale) => {
    await setLocale(language);
    await act(async () => { root.render(<InfoDialog pdf={pdf} name="Library.pdf" size={1024} onClose={() => {}} />); });
    return new Map([...host.querySelectorAll("dt")].map(label => [label.textContent, label.nextElementSibling?.textContent]));
  };

  try {
    const br = await rows("pt-BR");
    const us = await rows("en-US");
    expect(br.get("Criação")).toBe(date.toLocaleString("pt-BR", options));
    expect(us.get("Created")).toBe(date.toLocaleString("en-US", options));
    expect(br.get("Criação")).not.toBe(us.get("Created"));
    expect(br.get("Tamanho da página")).toBe("215,9 × 279,4 mm");
    expect(us.get("Page size")).toBe("8.50 × 11.00 in");
    expect(br.get("Título")).toBe("Library");
    expect(us.get("Title")).toBe("Library");
  } finally {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
