import { normalizeChatAgentMode } from "../../../../shared/agentPermissions";
import { FULL_ACCESS_LIMIT_MS, askingAccess } from "../../../../shared/fullAccessLimit";
import type { ChatParticipant } from "../../../../shared/types";

// Who may run in a never-asking mode now. Only in memory: after a restart
// nobody may, whatever a chat was saved with.
const leases = new Map<string, number>();

const keyOf = (conversationId: string, participantId: string): string => `${conversationId}:${participantId}`;

export function grantFullAccess(conversationId: string, participantId: string, now = Date.now()): string {
  const until = now + FULL_ACCESS_LIMIT_MS;
  leases.set(keyOf(conversationId, participantId), until);
  return new Date(until).toISOString();
}

export function revokeFullAccess(conversationId: string, participantId: string): void {
  leases.delete(keyOf(conversationId, participantId));
}

export function hasFullAccess(conversationId: string, participantId: string, now = Date.now()): boolean {
  return (leases.get(keyOf(conversationId, participantId)) ?? 0) > now;
}

/** The leases that ran out, as [conversationId, participantId]. */
export function expiredFullAccess(now = Date.now()): Array<[string, string]> {
  return [...leases].filter(([, until]) => until <= now).map(([key]) => {
    const split = key.lastIndexOf(":");
    return [key.slice(0, split), key.slice(split + 1)];
  });
}

export function isFullAccess(participant: Pick<ChatParticipant, "agentMode">): boolean {
  return normalizeChatAgentMode(participant.agentMode) === "full-access";
}

/** The member as it may run now: without a live lease, in its CLI's mode that asks. */
export function heldToFullAccessLease(conversationId: string, participant: ChatParticipant): ChatParticipant {
  if (!isFullAccess(participant) || hasFullAccess(conversationId, participant.id)) return participant;
  return inAskingMode(participant);
}

export function inAskingMode(participant: ChatParticipant): ChatParticipant {
  const { fullAccessUntil: _until, ...rest } = participant;
  return { ...rest, ...askingAccess(participant.kind, participant.permissions) };
}
