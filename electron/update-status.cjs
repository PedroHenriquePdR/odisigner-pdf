const REPOSITORY = "PedroHenriquePdR/odisigner-pdf";
const RELEASES_PAGE = `https://github.com/${REPOSITORY}/releases`;
const RELEASES_API = `https://api.github.com/repos/${REPOSITORY}/releases`;

function updateError(error) {
  // The updater logs its technical diagnostics. Keep a message key so an existing
  // error can be displayed in whichever language is active when a window reads it.
  const code = String(error?.code ?? "");
  let message = "The update could not be completed. Try again later.";
  if (["ENETUNREACH", "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT"].includes(code)
    || /net::ERR_(?:INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|CONNECTION|TIMED_OUT)/.test(error?.message)) {
    message = "Check your network connection and try again.";
  } else if (code === "EPERM" || code === "EACCES") {
    message = "Permission to save the update was denied.";
  } else if (code === "ERR_UPDATER_INVALID_SIGNATURE" || code === "ERR_UPDATER_NO_CHECKSUM" || code === "ERR_CHECKSUM_MISMATCH") {
    message = "The update could not be verified.";
  } else if (code.startsWith("ERR_UPDATER_") || code === "ERR_XML_MISSED_ELEMENT" || error?.statusCode === 404) {
    message = "The release files or update information are missing or invalid.";
  }
  return { state: "error", message };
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
  } catch { /* Retain the update failure when GitHub cannot confirm its release list. */ }
  return failure;
}

module.exports = { RELEASES_PAGE, updateCheckFailure, updateError };
