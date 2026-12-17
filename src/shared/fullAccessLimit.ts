import { applyChatAccessOptionById, chatAccessModeSet } from "./chatAccessModes";
import type { ChatAgentMode, ChatAgentPermissions, ChatProviderKind } from "./types";

// The CLIs' never-asking modes (Claude Code's Bypass permissions, Codex's Full
// Access, Antigravity's Skip permissions, Grok's Always-approve) are never a
// default in this fork, and last this long once the User chooses one.

export const FULL_ACCESS_LIMIT_MINUTES = 30;
export const FULL_ACCESS_LIMIT_MS = FULL_ACCESS_LIMIT_MINUTES * 60_000;

/** Said where the User is asked whether to turn one on. */
export const FULL_ACCESS_LIMIT_NOTE = `It turns off by itself after ${FULL_ACCESS_LIMIT_MINUTES} minutes, or when the app restarts. A reply still running then is stopped.`;

/** Each CLI's mode that asks, which a member goes back to. */
const ASKING_ACCESS_ID: Record<ChatProviderKind, string> = {
  "claude-code": "manual",
  "codex-cli": "workspace-write",
  "gemini-cli": "default",
  "grok-cli": "default"
};

/** A member's mode and rights in its CLI's mode that asks. */
export function askingAccess(kind: ChatProviderKind, permissions: ChatAgentPermissions | undefined): { agentMode: ChatAgentMode; permissions: ChatAgentPermissions } {
  return applyChatAccessOptionById(kind, ASKING_ACCESS_ID[kind], permissions);
}

export function askingAccessLabel(kind: ChatProviderKind): string {
  return chatAccessModeSet(kind).options.find((option) => option.id === ASKING_ACCESS_ID[kind])?.label ?? "Default";
}

/** Whole minutes left, at least 1 while any time is; undefined once over. */
export function fullAccessMinutesLeft(until: string | undefined, now: number): number | undefined {
  const left = until ? Date.parse(until) - now : Number.NaN;
  return left > 0 ? Math.ceil(left / 60_000) : undefined;
}
