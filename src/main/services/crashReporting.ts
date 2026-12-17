import type { UsageSignalAttributes } from "../../shared/usageSignals";
import { BackgroundFailureSeries } from "./backgroundFailures";
import { discardCrashReportData } from "./crashReportPreferences";
import { windowCrashWatch } from "./windowCrashWatch";

// This fork sends no crash or usage reports: the reporting SDK is not a
// dependency and nothing here opens a connection. The exports stay so the
// callers shared with upstream need no changes.

export const CRASH_REPORTS_ACTIVE_ARG = "--accordagents-crash-reports=on";

export interface CrashReportingStartResult {
  active: boolean;
  loadMs?: number;
  error?: string;
}

export function crashReportingActive(): boolean {
  return false;
}

export function sendUsageSignal(_name: string, _attributes: UsageSignalAttributes): boolean {
  return false;
}

export async function flushUsageSignals(_timeoutMs: number): Promise<boolean> {
  return false;
}

/** Counts failures of the app's background loops; they are reported nowhere. */
export const backgroundFailures = new BackgroundFailureSeries({ report: () => undefined });

export interface StopCrashReportingOptions {
  /** False keeps what an upstream build left in the profile. */
  discard?: boolean;
  turnedOff?: boolean;
}

/** Removes what an upstream build may have queued in this profile. */
export async function stopCrashReporting(userDataDir: string, options: StopCrashReportingOptions = {}): Promise<void> {
  windowCrashWatch.stop();
  if (options.discard === false) return;
  try {
    discardCrashReportData(userDataDir);
  } catch {
    // Nothing sends it, so what is left never leaves the computer.
  }
}
