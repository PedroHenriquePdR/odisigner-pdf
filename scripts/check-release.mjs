// Checks that a published Odisigner PDF release is complete for every platform: all installers are attached, and every
// update feed (Windows, macOS and Linux AppImage) offers that same version.
//
//   node scripts/check-release.mjs            # the latest release
//   node scripts/check-release.mjs v1.9.0     # a specific tag
//   node scripts/check-release.mjs v1.9.0 --public-downloads  # immediately after publication
//
// Exits non-zero and lists the problems if anything is missing or out of step. Used by scripts/release.mjs after
// publishing and by the daily "Release check" workflow.
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

export const RELEASES_REPO = "PedroHenriquePdR/odisigner-pdf";

/** The files produced by each release job, and the update feeds whose versions must match the release. */
export const RELEASE_ARTIFACTS = {
  "odisigner-pdf-windows": [
    { name: "Odisigner-PDF-Setup.exe", primaryDownload: true }, { name: "Odisigner-PDF-Setup.exe.blockmap" }, { name: "Odisigner-PDF-Portable.exe" },
    { name: "latest.yml", feed: true },
  ],
  "odisigner-pdf-macos": [
    { name: "Odisigner-PDF-mac.dmg", primaryDownload: true }, { name: "Odisigner-PDF-mac.dmg.blockmap" }, { name: "Odisigner-PDF-mac.zip" },
    { name: "Odisigner-PDF-mac.zip.blockmap" }, { name: "latest-mac.yml", feed: true },
  ],
  "odisigner-pdf-linux": [
    { name: "Odisigner-PDF-linux-x86_64.AppImage" }, { name: "Odisigner-PDF-linux-amd64.deb", primaryDownload: true }, { name: "latest-linux.yml", feed: true },
  ],
};
export const REQUIRED_ASSETS = Object.values(RELEASE_ARTIFACTS).flat();

const headers = { Accept: "application/vnd.github+json", "User-Agent": "odisigner-pdf-release-check" };
if (process.env.GITHUB_TOKEN || process.env.GH_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN || process.env.GH_TOKEN}`;

const publicHeaders = { "User-Agent": headers["User-Agent"] };

async function downloadDigest(url) {
  const response = await fetch(url, { headers: publicHeaders });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  const hash = createHash("sha256");
  let size = 0;
  for await (const chunk of response.body) {
    hash.update(chunk);
    size += chunk.length;
  }
  return { size, digest: "sha256:" + hash.digest("hex") };
}

async function checkPublicDownloads(tag, releasesUrl, assets) {
  const latest = await fetch(releasesUrl + "/latest", { headers: publicHeaders });
  if (!latest.ok) return [`Couldn't read the latest public release (${latest.status}).`];
  const current = (await latest.json()).tag_name;
  if (current !== tag) return [`The latest public release is ${current}, expected ${tag}.`];

  const problems = [];
  for (const { name } of REQUIRED_ASSETS.filter(asset => asset.primaryDownload)) {
    const asset = assets.get(name);
    if (!asset) continue; // The manifest check already reports it.
    const url = `https://github.com/${RELEASES_REPO}/releases/latest/download/${name}`;
    try {
      const expected = asset.digest || (await downloadDigest(asset.browser_download_url)).digest;
      const download = await downloadDigest(url);
      if (!download.size || download.size !== asset.size || download.digest !== expected) {
        problems.push(`The public download for ${name} differs from the asset published on ${tag}.`);
      }
    } catch (error) {
      problems.push(`Couldn't verify the public download for ${name}: ${error.message}`);
    }
  }
  return problems;
}

export async function checkRelease(tag = "latest", { publicDownloads = false } = {}) {
  if (publicDownloads && !/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error("Pass the expected version tag before --public-downloads.");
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
    const feed = await fetch(asset.browser_download_url, { headers: publicHeaders });
    if (!feed.ok) {
      problems.push(`Couldn't read ${required.name} (${feed.status}).`);
      continue;
    }
    const found = /^version:\s*(\S+)/m.exec(await feed.text())?.[1];
    if (found !== version) problems.push(`${required.name} offers version ${found ?? "(none)"}, not ${version}.`);
  }
  if (publicDownloads) problems.push(...await checkPublicDownloads(tag, releasesUrl, assets));
  return { tag: release.tag_name, problems };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { tag, problems } = await checkRelease(process.argv[2] ?? "latest", { publicDownloads: process.argv.includes("--public-downloads") });
  if (problems.length) {
    console.error(`Release ${tag} is incomplete:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  if (tag === null) console.log("Odisigner PDF has no published stable release yet.");
  else console.log(`Release ${tag} is complete: every platform's installers and update feeds are at the same version.`);
}
