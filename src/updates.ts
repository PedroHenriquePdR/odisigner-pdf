export const RELEASES_URL = "https://github.com/PedroHenriquePdR/odisigner-pdf/releases";

/** One line about the updater's state, shared by the start screen and Settings. */
export function updateSummary(status: UpdateStatus): string {
  switch (status.state) {
    case "checking": return "Checking for updates…";
    case "downloading": return `Downloading ${status.version} (${status.percent ?? 0}%)`;
    case "ready": return `Version ${status.version} is ready to install.`;
    case "available": return `Odisigner PDF ${status.version} is available to download.`;
    case "unpublished": return "No stable release is available yet.";
    case "latest": return "You're up to date.";
    case "error": return `Couldn't check for updates. ${status.message ?? "Try again."}`;
    case "unsupported": return "This copy doesn't update itself.";
    default: return "";
  }
}
