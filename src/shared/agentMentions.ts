import type { ChatParticipant, ChatProviderKind } from "./types";

// Fork: in a chat with a main session, a message on the main timeline that
// names an agent (@claude, @codex, @antigravity, @grok) goes to that agent,
// which joins the chat if it is not in it yet; @all goes to the main session
// and to one member of every agent of the chat. FORK_CHANGES.md.

export const ALL_AGENTS_HANDLE = "all";

/** The name each CLI is called by, and the handle its new member gets. */
export const AGENT_MENTION_HANDLES: Record<ChatProviderKind, string> = {
  "claude-code": "claude",
  "codex-cli": "codex",
  "gemini-cli": "antigravity",
  "grok-cli": "grok"
};

const KIND_BY_NAME = new Map<string, ChatProviderKind>([
  ...Object.entries(AGENT_MENTION_HANDLES).map(([kind, name]) => [name, kind as ChatProviderKind] as const),
  ["gemini", "gemini-cli"]
]);

// Not an e-mail, a package (@types/node) or a domain (@claude.ai).
const MENTION = /(?<![\w@./-])@([A-Za-z0-9][\w-]{0,31})(?![\w/-]|\.\w)/g;

type Member = Pick<ChatParticipant, "id" | "handle" | "kind">;

export interface AgentMentionRoute {
  /** The members already in the chat it goes to. */
  memberIds: string[];
  /** CLIs named that have no member here yet. */
  newKinds: ChatProviderKind[];
  /** @all: every other agent of the chat joins too. */
  all: boolean;
}

/** The one member that answers for a CLI: the main session on it, else the first. */
function memberOfKind(members: readonly Member[], mainId: string, kind: ChatProviderKind): Member | undefined {
  const own = members.filter((member) => member.kind === kind);
  return own.find((member) => member.id === mainId) ?? own[0];
}

/** Whom the message names; undefined when it names no agent or member, and
 *  so goes to the main session as always. */
export function agentMentionRoute(content: string, members: readonly Member[], mainId: string): AgentMentionRoute | undefined {
  const text = content.replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ");
  const memberIds = new Set<string>();
  const newKinds = new Set<ChatProviderKind>();
  let all = false;
  for (const [, name] of text.matchAll(MENTION)) {
    const handle = name!.toLowerCase();
    const kind = KIND_BY_NAME.get(handle);
    const member = members.find((item) => item.handle.toLowerCase() === handle) ?? (kind && memberOfKind(members, mainId, kind));
    if (member) memberIds.add(member.id);
    else if (kind) newKinds.add(kind);
    else if (handle === ALL_AGENTS_HANDLE) all = true;
  }
  if (all) {
    memberIds.add(mainId);
    for (const kind of Object.keys(AGENT_MENTION_HANDLES) as ChatProviderKind[]) {
      const member = memberOfKind(members, mainId, kind);
      if (member) memberIds.add(member.id);
    }
  }
  return memberIds.size > 0 || newKinds.size > 0 ? { memberIds: [...memberIds], newKinds: [...newKinds], all } : undefined;
}
