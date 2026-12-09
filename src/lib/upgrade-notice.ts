import "server-only";
import { readFileSync } from "node:fs";

let mounted: boolean | undefined;

/** Whether something is mounted at /data, read from /proc/self/mountinfo. Any read error counts as no. */
function dataMounted(): boolean {
  if (mounted !== undefined) return mounted;
  try {
    // Each line: id parent major:minor root mount-point options ... (mount point is field 5).
    mounted = readFileSync("/proc/self/mountinfo", "utf8")
      .split("\n")
      .some((line) => line.split(" ")[4] === "/data");
  } catch {
    mounted = false;
  }
  return mounted;
}

/**
 * Whether to warn admins that 2.0 needs a /data volume: in production, when no /data mount
 * is found. Dev skips the check (there's no /proc on a laptop); SHOW_UPGRADE_NOTICE=1 forces
 * the notice on anywhere, to see it.
 */
export function needsDataVolume(): boolean {
  if (process.env.SHOW_UPGRADE_NOTICE === "1") return true;
  if (process.env.NODE_ENV !== "production") return false;
  return !dataMounted();
}
