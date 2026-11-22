import changelog from "../CHANGELOG.md?raw";
import { version as installed } from "../package.json";

export interface Release {
  project: "Odisigner PDF" | "Folio";
  version: string;
  items: string[];
}

// The bundled changelog uses "## version" headings and "- " bullets with indented continuations.
function parse(text: string, project: Release["project"]): Release[] {
  const releases: Release[] = [];
  let current: Release | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("#")) {
      const version = line.match(/^##\s+(\d+\.\d+\.\d+)\s*$/)?.[1];
      current = version ? { project, version, items: [] } : undefined;
      if (current) releases.push(current);
      continue;
    }
    if (!current) continue;
    if (line.startsWith("- ")) current.items.push(line.slice(2).trim());
    else if (line.trim() && current.items.length) current.items[current.items.length - 1] += " " + line.trim();
  }
  return releases;
}

const byVersion = new Intl.Collator("en", { numeric: true });
const [current, archive = ""] = changelog.split(/^# Histórico do Folio[ \t]*\r?$/m);
const currentReleases = parse(current, "Odisigner PDF").filter(r => byVersion.compare(r.version, installed) <= 0);
export const releases = [...currentReleases, ...parse(archive, "Folio")];

export function takeUpgradeNotes(): Release[] {
  const key = "odisigner-pdf:last-opened-version";
  try {
    const previous = localStorage.getItem(key);
    if (previous && byVersion.compare(installed, previous) <= 0) return [];
    localStorage.setItem(key, installed);
    return previous ? currentReleases.filter(r => byVersion.compare(r.version, previous) > 0) : [];
  } catch {
    return []; // If the version can't be saved, don't repeat the popup on every launch.
  }
}
