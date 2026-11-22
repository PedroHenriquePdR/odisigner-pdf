import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { releases, takeUpgradeNotes } from "./releaseNotes";

vi.mock("../package.json", () => ({ version: "1.2.0" }));
vi.mock("../CHANGELOG.md?raw", () => ({ default: [
  "# Histórico de versões",
  "## Em desenvolvimento", "- Unreleased work",
  "## 1.3.0", "- Future version",
  "## 1.2.0", "- Current version",
  "## 1.1.0", "- First change",
  "# Histórico do Folio",
  "## 2.0.0", "- Original project",
  "## 1.1.0", "- Same version number in the original project",
].join("\n") }));

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value) });
});

afterEach(() => vi.unstubAllGlobals());

it("shows the installed project's changes and the complete, separately attributed Folio history in Settings", () => {
  expect(releases.map(r => [r.project, r.version])).toEqual([
    ["Odisigner PDF", "1.2.0"], ["Odisigner PDF", "1.1.0"], ["Folio", "2.0.0"], ["Folio", "1.1.0"],
  ]);
});

it("opens the library on first use even when a Folio profile has a previous version", () => {
  storage.set("folio:last-opened-version", "1.0.0");
  storage.set("folio:sidebar", "1");
  expect(takeUpgradeNotes()).toEqual([]);
  expect(storage.get("odisigner-pdf:last-opened-version")).toBe("1.2.0");
  expect(storage.get("folio:last-opened-version")).toBe("1.0.0");
});

it("shows skipped Odisigner PDF versions once and leaves Folio entries in the archive", () => {
  storage.set("odisigner-pdf:last-opened-version", "1.0.0");
  expect(takeUpgradeNotes().map(r => r.items)).toEqual([["Current version"], ["First change"]]);
  expect(takeUpgradeNotes()).toEqual([]);
});
