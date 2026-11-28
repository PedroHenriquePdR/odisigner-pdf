import { t } from "./i18n";

export const RELEASES_URL = "https://github.com/PedroHenriquePdR/odisigner-pdf/releases";

/** One line about the updater's state, shared by the start screen and Settings. */
export function updateSummary(status: UpdateStatus): string {
  switch (status.state) {
    case "checking": return t("Checking for updates…");
    case "downloading": return t("Downloading {version} ({percent}%)", { version: status.version ?? "", percent: status.percent ?? 0 });
    case "ready": return t("Version {version} is ready to install.", { version: status.version ?? "" });
    case "available": return t("Odisigner PDF {version} is available to download.", { version: status.version ?? "" });
    case "unpublished": return t("No stable release is available yet.");
    case "latest": return t("You're up to date.");
    case "error": return t("Couldn't check for updates. {detail}", { detail: status.message || t("Try again.") });
    case "unsupported": return t("This copy doesn't update itself.");
    default: return "";
  }
}
