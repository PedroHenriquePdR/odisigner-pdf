const assert = require("node:assert/strict");
const { test } = require("node:test");
const { GitHubProvider } = require("electron-updater/out/providers/GitHubProvider");
const { updateCheckFailure } = require("../electron/update-status.cjs");

const api = "https://api.github.com/repos/PedroHenriquePdR/odisigner-pdf/releases";
const invalidFeed = Object.assign(new Error("Cannot parse releases feed"), { code: "ERR_UPDATER_INVALID_RELEASE_FEED" });

async function statusFromFeed(body, fetch) {
  const urls = [];
  const provider = new GitHubProvider(require("../package.json").build.publish[0], { allowPrerelease: false }, {
    platform: process.platform,
    executor: { async request(options) {
      urls.push(options.hostname + options.path);
      return body;
    } },
  });
  const status = await provider.getLatestVersion().catch(error => updateCheckFailure(error, fetch));
  assert.deepEqual(urls, ["github.com/PedroHenriquePdR/odisigner-pdf/releases.atom"]);
  return status;
}

test("an empty feed and an empty public release list report no published release", async () => {
  const empty = async () => Response.json([]);
  const status = await statusFromFeed('<feed xmlns="http://www.w3.org/2005/Atom"><title>Releases</title></feed>', empty);
  assert.deepEqual(status, { state: "unpublished" });
  const missing = Object.assign(new Error("No published versions on GitHub"), { code: "ERR_UPDATER_NO_PUBLISHED_VERSIONS" });
  assert.deepEqual(await updateCheckFailure(missing, empty), { state: "unpublished" });
  assert.equal((await updateCheckFailure(missing, async () => new Response(null, { status: 503 }))).state, "error");
});

test("a gateway HTML page does not hide an unavailable release API or a published version", async () => {
  const body = "<html><title>Temporary gateway failure</title></html>";
  const unavailable = await statusFromFeed(body, async () => new Response(null, { status: 503 }));
  assert.equal(unavailable.state, "error");
  const published = await statusFromFeed(body, async () => Response.json([{ prerelease: false }]));
  assert.equal(published.state, "error");
});

test("an ambiguous feed error is unpublished only when GitHub confirms no stable release", async () => {
  const calls = [];
  const status = await updateCheckFailure(invalidFeed, async (url, options) => {
    calls.push(url);
    assert.equal(options.credentials, "omit");
    if (url === api + "?per_page=1") return Response.json([{ prerelease: true }]);
    return new Response(null, { status: 404 });
  });
  assert.deepEqual(calls, [api + "?per_page=1", api + "/latest"]);
  assert.deepEqual(status, { state: "unpublished" });

  const olderStable = await updateCheckFailure(invalidFeed, async url =>
    Response.json(url.endsWith("/latest") ? { tag_name: "v1.0.0" } : [{ prerelease: true }]));
  assert.equal(olderStable.state, "error");
});

test("an empty repository and a missing repository produce different results", async () => {
  const missing = Object.assign(new Error("Not Found"), { statusCode: 404 });
  assert.deepEqual(await updateCheckFailure(missing, async () => Response.json([])), { state: "unpublished" });
  assert.equal((await updateCheckFailure(missing, async () => new Response(null, { status: 404 }))).state, "error");
});

test("connection, permission and published artifact failures remain visible", async () => {
  const offline = Object.assign(new Error("Connection unavailable"), { code: "ENETUNREACH" });
  const metadata = Object.assign(new Error("Cannot find latest.yml"), { code: "ERR_UPDATER_CHANNEL_FILE_NOT_FOUND" });
  for (const [error, message] of [[offline, "Check your network connection and try again."],
    [metadata, "The release files or update information are missing or invalid."]]) {
    assert.deepEqual(await updateCheckFailure(error, async () => Response.json([])), { state: "error", message });
  }
  assert.equal((await updateCheckFailure(invalidFeed, async () => new Response(null, { status: 403 }))).state, "error");
  assert.equal((await updateCheckFailure(invalidFeed, async () => Response.json([{ prerelease: false }]))).state, "error");
});
