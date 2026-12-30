import { createContext, type ReactNode } from "react";
import { UsersIcon } from "@phosphor-icons/react";

import { AGENT_MENTION_HANDLES, ALL_AGENTS_HANDLE } from "../../../shared/agentMentions";
import { CLI_PROVIDER_SETUP } from "../../../shared/cliReadiness";
import type { ChatParticipant, ChatProviderKind } from "../../../shared/types";

// Fork: whom "@" offers in a chat with a main session (shared/agentMentions.ts):
// its members under the names they answer to, the agents that would join it,
// and @all. FORK_CHANGES.md.

const OPTION_ID = "agent-mention:";
const ALL_ID = `${OPTION_ID}${ALL_AGENTS_HANDLE}`;
const NO_KINDS: readonly ChatProviderKind[] = [];

/** The open chat's agents with no member in it yet. */
export const JoinableAgentsContext = createContext<readonly ChatProviderKind[]>(NO_KINDS);

export function agentMentionOptions(
  participants: readonly ChatParticipant[],
  main: ChatParticipant,
  joinable: readonly ChatProviderKind[]
): ChatParticipant[] {
  const members = participants.filter((participant) => participant.id !== main.id);
  const taken = new Set(members.map((member) => member.handle.toLowerCase()));
  const mainName = AGENT_MENTION_HANDLES[main.kind];
  const present = new Set([main.kind, ...members.map((member) => member.kind)]);
  const joining = joinable.filter((kind) => !present.has(kind));
  const options = [
    // The main session answers to its CLI's name, unless a member has it.
    taken.has(mainName) ? main : { ...main, handle: mainName },
    ...members,
    ...joining.map((kind): ChatParticipant => ({ ...main, id: `${OPTION_ID}${kind}`, kind, handle: AGENT_MENTION_HANDLES[kind], hostId: undefined, hostLabel: undefined }))
  ];
  return options.length > 1 ? [...options, { ...main, id: ALL_ID, handle: ALL_AGENTS_HANDLE }] : options;
}

export function agentMentionLabel(participant: ChatParticipant): string {
  if (participant.id === ALL_ID) return "Every agent of this chat";
  const label = CLI_PROVIDER_SETUP[participant.kind].label;
  return participant.id.startsWith(OPTION_ID) ? `${label} · joins the chat` : label;
}

export function agentMentionMark(participant: ChatParticipant, mark: (participant: ChatParticipant) => ReactNode): ReactNode {
  return participant.id === ALL_ID ? <UsersIcon size={16} aria-hidden /> : mark(participant);
}
