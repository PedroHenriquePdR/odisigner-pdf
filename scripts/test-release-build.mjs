import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { checkRelease, RELEASE_ARTIFACTS, RELEASES_REPO } from "./check-release.mjs";
import { artifactIds, releaseFiles, selectBuild, successfulAttempt, verifyReleaseTag, verifySourceRemote, SOURCE_REPO } from "./release-build.mjs";

const tag = "v1.2.3";
const commit = "a".repeat(40);
const build = {
  id: 42, event: "push", head_branch: tag, head_sha: commit, path: ".github/workflows/release-build.yml", head_repository: { full_name: SOURCE_REPO },
  status: "completed", conclusion: "success", run_attempt: 2,
};
const select = (...runs) => selectBuild({ total_count: runs.length, workflow_runs: runs }, tag, commit);

test("publisher requires the original tag object and a commit on canonical main", () => {
  const tagObject = "1".repeat(40), main = "b".repeat(40);
  const responses = new Map([
    [`git/ref/tags/${tag}`, { ref: `refs/tags/${tag}`, object: { sha: tagObject } }],
    ["git/ref/heads/main", { object: { sha: main } }],
    [`compare/${commit}...${main}?per_page=1`, { merge_base_commit: { sha: commit } }],
  ]);
  const verify = () => verifyReleaseTag(key => responses.get(key), tag, tagObject, commit);
  verify();
  responses.get(`compare/${commit}...${main}?per_page=1`).merge_base_commit.sha = "c".repeat(40);
  assert.throws(verify, /main branch/);
  responses.get("git/ref/heads/main").object.sha = commit;
  verify();
  responses.get(`git/ref/tags/${tag}`).object.sha = main;
  assert.throws(verify, /differs from the local tag/);
});

test("only a unique matching tag-push build can supply a successful attempt", () => {
  assert.equal(select(), null);
  assert.equal(successfulAttempt(select(build), 42), 2);
  for (const change of [{ event: "workflow_dispatch" }, { head_sha: "b".repeat(40) }, { head_branch: "main" },
    { path: ".github/workflows/ci.yml" }, { head_repository: { full_name: "example/fork" } }]) {
    assert.throws(() => select({ ...build, ...change }));
  }
  assert.throws(() => select(build, { ...build, id: 43 }));
  for (const change of [{ conclusion: "failure" }, { conclusion: "skipped" }, { status: "in_progress" }, { id: 43 }]) {
    assert.throws(() => successfulAttempt({ ...build, ...change }, 42));
  }
});

test("archives must be unexpired and belong to the same run and SHA", () => {
  const groups = Object.keys(RELEASE_ARTIFACTS);
  const archives = groups.map((name, i) => ({ name, id: i + 1, expired: false, workflow_run: { id: 42, head_sha: commit } }));
  const ids = (artifacts) => artifactIds({ total_count: artifacts.length, artifacts }, build);
  assert.equal(ids(archives), ids(archives.toReversed()));
  for (const change of [{ name: groups[1] }, { expired: true }, { workflow_run: { id: 44, head_sha: commit } },
    { workflow_run: { id: 42, head_sha: "b".repeat(40) } }]) {
    assert.throws(() => ids([{ ...archives[0], ...change }, ...archives.slice(1)]));
  }
  assert.notEqual(ids([{ ...archives[0], id: 4 }, ...archives.slice(1)]), ids(archives));
  assert.throws(() => ids([...archives, archives[0]]));
});

test("only manifest files from the correct platform directory can be published", (t) => {
  const folder = mkdtempSync(path.join(tmpdir(), "odisigner-pdf-release-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  for (const [group, assets] of Object.entries(RELEASE_ARTIFACTS)) {
    mkdirSync(path.join(folder, group));
    for (const { name } of assets) writeFileSync(path.join(folder, group, name), "");
  }
  const mac = path.join(folder, "odisigner-pdf-macos");
  const win = path.join(folder, "odisigner-pdf-windows");
  const files = releaseFiles(folder);
  assert.ok(files.includes(path.join(mac, "Odisigner-PDF-mac.zip.blockmap")));
  assert.ok(files.includes(path.join(mac, "Odisigner-PDF-mac.dmg.blockmap")));
  writeFileSync(path.join(mac, "unrelated.exe"), "");
  assert.throws(() => releaseFiles(folder));
  rmSync(path.join(mac, "unrelated.exe"));
  renameSync(path.join(mac, "latest-mac.yml"), path.join(win, "latest-mac.yml"));
  assert.throws(() => releaseFiles(folder));
  rmSync(path.join(win, "latest-mac.yml"));
  mkdirSync(path.join(mac, "latest-mac.yml"));
  assert.throws(() => releaseFiles(folder));
});

test("release remotes must point only to the Odisigner PDF source repository", () => {
  assert.equal(SOURCE_REPO, "PedroHenriquePdR/odisigner-pdf");
  assert.equal(RELEASES_REPO, SOURCE_REPO);
  for (const url of [
    "https://github.com/PedroHenriquePdR/odisigner-pdf.git",
    "ssh://git@github.com/PedroHenriquePdR/odisigner-pdf.git",
    "git@github.com:PedroHenriquePdR/odisigner-pdf",
  ]) verifySourceRemote(url);
  for (const url of [
    "https://github.com/Forward-Future/folio.git",
    "https://example.com/PedroHenriquePdR/odisigner-pdf.git",
    "git@github.com:someone/odisigner-pdf.git",
  ]) assert.throws(() => verifySourceRemote(url), /origin/);
});

const releaseApi = "https://api.github.com/repos/PedroHenriquePdR/odisigner-pdf/releases";
const json = (data, status = 200) => Response.json(data, { status });

test("only a confirmed absence of published releases can skip the daily check", async (t) => {
  const latest = releaseApi + "/latest";
  const firstPage = releaseApi + "?per_page=100&page=1";
  const secondPage = releaseApi + "?per_page=100&page=2";
  const routes = new Map([[latest, () => json({}, 404)], [firstPage, () => json([])]]);
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(routes.has(url), "unexpected release URL: " + url);
    return routes.get(url)();
  });
  assert.deepEqual(await checkRelease(), { tag: null, problems: [] });

  routes.set(firstPage, () => json([{ draft: true, prerelease: false }]));
  assert.deepEqual(await checkRelease(), { tag: null, problems: [] });
  routes.set(firstPage, () => json([{ draft: false, prerelease: true }]));
  assert.deepEqual(await checkRelease(), { tag: null, problems: [] });
  routes.set(firstPage, () => json(Array(100).fill({ draft: true, prerelease: false })));
  routes.set(secondPage, () => json([{ draft: false, prerelease: false }]));
  assert.ok((await checkRelease()).problems.length > 0);

  for (const status of [403, 404, 500]) {
    routes.set(firstPage, () => json({}, status));
    assert.ok((await checkRelease()).problems.length > 0, "release list error " + status);
  }
  routes.set(latest, () => json({}, 500));
  routes.set(firstPage, () => json([]));
  assert.ok((await checkRelease()).problems.length > 0);
  routes.set(releaseApi + "/tags/" + tag, () => json({}, 404));
  assert.ok((await checkRelease(tag)).problems.length > 0);
});

test("published releases require the Windows, macOS and Linux installers and working update feeds", async (t) => {
  const release = { tag_name: tag, assets: [] };
  const feed = new Map();
  for (const { name } of Object.values(RELEASE_ARTIFACTS).flat()) {
    const url = "https://example.test/releases/" + name;
    release.assets.push({ name, browser_download_url: url });
    if (name.endsWith(".yml")) feed.set(url, () => new Response("version: 1.2.3\n"));
  }
  t.mock.method(globalThis, "fetch", async (url) => url === releaseApi + "/latest" ? json(release) : feed.get(url)());
  assert.deepEqual(await checkRelease(), { tag, problems: [] });
  release.assets = release.assets.filter(({ name }) => name !== "Odisigner-PDF-linux-amd64.deb");
  feed.set("https://example.test/releases/latest-mac.yml", () => new Response("version: 9.9.9\n"));
  feed.set("https://example.test/releases/latest.yml", () => new Response("version: 1.2.3\n", { status: 404 }));
  const { problems } = await checkRelease();
  assert.equal(problems.length, 3);
  assert.ok(problems.some((s) => s.includes("Odisigner-PDF-linux-amd64.deb")));
  assert.ok(problems.some((s) => s.includes("latest-mac.yml") && s.includes("9.9.9")));
  assert.ok(problems.some((s) => s.includes("latest.yml") && s.includes("404")));
});

test("publication checks the expected latest tag and all three public download links", async (t) => {
  const names = ["Odisigner-PDF-linux-amd64.deb", "Odisigner-PDF-Setup.exe", "Odisigner-PDF-mac.dmg"];
  const prefix = `https://github.com/${SOURCE_REPO}/releases/latest/download/`;
  const release = {
    tag_name: tag, assets: Object.values(RELEASE_ARTIFACTS).flat().map(({ name }) => ({
      name, size: 3, digest: "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      browser_download_url: "https://example.test/" + name,
    })),
  };
  let latestTag = "v1.2.2";
  const downloads = new Set();
  let unavailable;
  let stale;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === releaseApi + "/tags/" + tag) return json(release);
    if (url.startsWith("https://example.test/")) return new Response(url.endsWith(".yml") ? "version: 1.2.3\n" : "abc");
    assert.equal(new Headers(options.headers).has("Authorization"), false);
    if (url === releaseApi + "/latest") return json({ tag_name: latestTag });
    assert.ok(url.startsWith(prefix));
    downloads.add(url.slice(prefix.length));
    if (unavailable && url.endsWith(unavailable)) return new Response(null, { status: 404 });
    return new Response(stale && url.endsWith(stale) ? "abd" : "abc", { headers: { "Content-Length": "3" } });
  });
  const check = () => checkRelease(tag, { publicDownloads: true });
  assert.ok((await check()).problems.some(problem => problem.includes(latestTag)));
  latestTag = tag;
  unavailable = names[0];
  assert.ok((await check()).problems.some(problem => problem.includes(unavailable)));
  unavailable = undefined;
  stale = names[1]; // Same size as the tagged download, different bytes.
  assert.ok((await check()).problems.some(problem => problem.includes(stale)));
  stale = undefined;
  release.assets.find(asset => asset.name === names[2]).digest = null;
  downloads.clear();
  assert.deepEqual(await check(), { tag, problems: [] });
  assert.deepEqual([...downloads].sort(), names.sort());
});

test("package identities, OS associations and release assets agree with the publisher", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const { build } = pkg;
  assert.equal(build.appId, "io.github.pedrohenriquepdr.odisignerpdf");
  assert.equal(pkg.name, "odisigner-pdf");
  assert.equal(pkg.desktopName, "odisigner-pdf.desktop");
  assert.equal(build.linux.executableName, pkg.name);
  assert.equal(build.linux.syncDesktopName, true);
  assert.ok(build.linux.mimeTypes.includes("application/pdf"));
  assert.equal(build.productName, "Odisigner PDF");
  assert.equal(pkg.productName, build.productName);
  assert.equal(`${build.publish[0].owner}/${build.publish[0].repo}`, SOURCE_REPO);
  assert.equal(pkg.repository.url, `https://github.com/${SOURCE_REPO}.git`);
  // Windows registers OpenWithProgids explicitly. A builder association would replace the existing PDF default.
  assert.deepEqual(build.fileAssociations ?? [], []);
  assert.deepEqual(build.win.fileAssociations ?? [], []);
  const macTypes = build.mac.fileAssociations.flatMap((type) => [type.ext].flat().map((ext) => [ext, type.role, type.rank]));
  assert.deepEqual(macTypes.sort(), [["doc", "Viewer", "Alternate"], ["docx", "Viewer", "Alternate"], ["pdf", "Viewer", "Alternate"]]);
  const dmg = build.dmg.artifactName;
  const zip = build.mac.artifactName.replace("${ext}", "zip");
  const artifacts = {
    "odisigner-pdf-windows": [build.nsis.artifactName, build.nsis.artifactName + ".blockmap", build.portable.artifactName, "latest.yml"],
    "odisigner-pdf-macos": [dmg, dmg + ".blockmap", zip, zip + ".blockmap", "latest-mac.yml"],
    "odisigner-pdf-linux": [build.appImage.artifactName, build.deb.artifactName, "latest-linux.yml"],
  };
  assert.deepEqual(Object.keys(RELEASE_ARTIFACTS).sort(), Object.keys(artifacts).sort());
  for (const [platform, names] of Object.entries(artifacts)) {
    assert.deepEqual(RELEASE_ARTIFACTS[platform].map(({ name }) => name).sort(), names.sort());
  }
});
