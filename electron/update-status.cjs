const REPOSITORY = "PedroHenriquePdR/odisigner-pdf";
const RELEASES_PAGE = `https://github.com/${REPOSITORY}/releases`;
const RELEASES_API = `https://api.github.com/repos/${REPOSITORY}/releases`;

function updateError(error) {
  return { state: "error", message: String(error?.message || error).split("\n")[0] };
}

async function updateCheckFailure(error, fetch) {
  const failure = updateError(error);
  const code = error?.code;
  const mayBeEmpty = error?.statusCode === 404 || code === "ERR_UPDATER_NO_PUBLISHED_VERSIONS" ||
    code === "ERR_UPDATER_INVALID_RELEASE_FEED" ||
    (code === "ERR_XML_MISSED_ELEMENT" && error.message === "No published versions on GitHub");
  if (!mayBeEmpty) return failure;

  // An empty Atom feed and an HTML error page can produce the same updater error.
  // Check the public release list before reporting that no stable version has been published.
  const options = { headers: { Accept: "application/vnd.github+json" }, credentials: "omit", redirect: "error", signal: AbortSignal.timeout(5000) };
  try {
    const response = await fetch(RELEASES_API + "?per_page=1", options);
    if (!response.ok) return failure;
    const releases = await response.json();
    if (!Array.isArray(releases)) return failure;
    if (releases.length === 0) return { state: "unpublished" };
    // A recent prerelease can have an older stable release beneath it.
    if (releases[0]?.prerelease === true && (await fetch(RELEASES_API + "/latest", options)).status === 404) {
      return { state: "unpublished" };
    }
  } catch { /* Retain the updater's original error when GitHub cannot confirm its release list. */ }
  return failure;
}

module.exports = { RELEASES_PAGE, updateCheckFailure, updateError };
