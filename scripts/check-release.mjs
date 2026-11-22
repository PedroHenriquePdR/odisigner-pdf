// Checks that a published Odisigner PDF release is complete for every platform: all installers are attached, and every
// update feed (Windows, macOS and Linux AppImage) offers that same version.
//
//   node scripts/check-release.mjs            # the latest release
//   node scripts/check-release.mjs v1.9.0     # a specific tag
//
// Exits non-zero and lists the problems if anything is missing or out of step. Used by scripts/release.mjs after
// publishing and by the daily "Release check" workflow.
import { pathToFileURL } from "node:url";

export const RELEASES_REPO = "PedroHenriquePdR/odisigner-pdf";

/** The files produced by each release job, and the update feeds whose versions must match the release. */
export const RELEASE_ARTIFACTS = {
  "odisigner-pdf-windows": [
    { name: "Odisigner-PDF-Setup.exe" }, { name: "Odisigner-PDF-Setup.exe.blockmap" }, { name: "Odisigner-PDF-Portable.exe" },
    { name: "latest.yml", feed: true },
  ],
  "odisigner-pdf-macos": [
    { name: "Odisigner-PDF-mac.dmg" }, { name: "Odisigner-PDF-mac.dmg.blockmap" }, { name: "Odisigner-PDF-mac.zip" },
    { name: "Odisigner-PDF-mac.zip.blockmap" }, { name: "latest-mac.yml", feed: true },
  ],
  "odisigner-pdf-linux": [
    { name: "Odisigner-PDF-linux-x86_64.AppImage" }, { name: "Odisigner-PDF-linux-amd64.deb" }, { name: "latest-linux.yml", feed: true },
  ],
};
export const REQUIRED_ASSETS = Object.values(RELEASE_ARTIFACTS).flat();

const headers = { Accept: "application/vnd.github+json", "User-Agent": "odisigner-pdf-release-check" };
if (process.env.GITHUB_TOKEN || process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN || process.env.GH_TOKEN}`;

export async function checkRelease(tag = "latest") {
  const releasesUrl = `https://api.github.com/repos/${RELEASES_REPO}/releases`;
  const url = tag === "latest" ? `${releasesUrl}/latest` : `${releasesUrl}/tags/${encodeURIComponent(tag)}`;
  const response = await fetch(url, { headers });
  if (tag === "latest" && response.status === 404) {
    // A 404 can also mean the repository is inaccessible. Only a successful list can confirm
    // that the project is awaiting its first stable release. Drafts and prereleases have no latest feed.
    for (let page = 1; ; page++) {
      const list = await fetch(`${releasesUrl}?per_page=100&page=${page}`, { headers });
      if (!list.ok) return { tag, problems: [`Couldn't list releases (${list.status}).`] };
      const entries = await list.json();
      if (entries.some((entry) => !entry.draft && !entry.prerelease)) break;
      if (entries.length < 100) return { tag: null, problems: [] };
    }
  }
  if (!response.ok) return { tag, problems: [`Couldn't read the ${tag} release (${response.status}).`] };
  const release = await response.json();
  const version = release.tag_name.replace(/^v/, "");
  const assets = new Map(release.assets.map((a) => [a.name, a]));
  const problems = [];
  for (const required of REQUIRED_ASSETS) {
    const asset = assets.get(required.name);
    if (!asset) {
      problems.push(`${required.name} is missing.`);
      continue;
    }
    if (!required.feed) continue;
    const feed = await fetch(asset.browser_download_url, { headers: { "User-Agent": headers["User-Agent"] } });
    if (!feed.ok) {
      problems.push(`Couldn't read ${required.name} (${feed.status}).`);
      continue;
    }
    const found = /^version:\s*(\S+)/m.exec(await feed.text())?.[1];
    if (found !== version) problems.push(`${required.name} offers version ${found ?? "(none)"}, not ${version}.`);
  }
  return { tag: release.tag_name, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { tag, problems } = await checkRelease(process.argv[2] ?? "latest");
  if (problems.length) {
    console.error(`Release ${tag} is incomplete:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  if (tag === null) console.log("Odisigner PDF has no published stable release yet.");
  else console.log(`Release ${tag} is complete: every platform's installers and update feeds are at the same version.`);
}
