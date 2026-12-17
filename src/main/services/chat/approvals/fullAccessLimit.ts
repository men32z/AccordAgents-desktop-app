import { FULL_ACCESS_LIMIT_MINUTES, askingAccessLabel } from "../../../../shared/fullAccessLimit";
import { chatAccessModeSet } from "../../../../shared/chatAccessModes";
import type { Conversation } from "../../../../shared/types";
import { chatParticipants } from "../members/identity";
import { addConversationWarning, createChatMessage } from "../store/messages";
import type { ChatModules } from "../modules";
import type { ChatDependencies } from "../dependencies";
import { expiredFullAccess, hasFullAccess, inAskingMode, isFullAccess, revokeFullAccess } from "./fullAccessLeases";

/** Looked at this often rather than with one long timer, which a sleeping
 *  computer would hold back. */
const CHECK_MS = 5_000;

/** Ends never-asking modes: when their time is over, and wherever a chat was
 *  saved with one nobody turned on in this run of the app. */
export class FullAccessLimit {
  private timer?: ReturnType<typeof setInterval>;
  private readonly ending = new Set<string>();

  constructor(
    private readonly chat: Pick<ChatModules, "agentEnvironment" | "claudeModes" | "host" | "store">,
    private readonly deps: Pick<ChatDependencies, "debugLogs">
  ) {}

  /** Every save of a chat passes here once it is written. */
  noteSaved(conversation: Conversation): void {
    if (conversation.kind !== "chat") return;
    for (const member of chatParticipants(conversation)) {
      if (!isFullAccess(member) || !this.chat.host.runsHere(member)) continue;
      if (hasFullAccess(conversation.id, member.id)) this.watch();
      else this.endSoon(conversation.id, member.id);
    }
  }

  /** Ends every mode whose time is over (the timer's tick). */
  async endExpired(now = Date.now()): Promise<void> {
    await Promise.all(expiredFullAccess(now).map(([conversationId, participantId]) => this.end(conversationId, participantId)));
  }

  private watch(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.endExpired(), CHECK_MS);
    this.timer.unref?.();
  }

  private endSoon(conversationId: string, participantId: string): void {
    // After the save that told of it has left the chat's queue.
    setImmediate(() => void this.end(conversationId, participantId));
  }

  private async end(conversationId: string, participantId: string): Promise<void> {
    const key = `${conversationId}:${participantId}`;
    if (this.ending.has(key)) return;
    this.ending.add(key);
    // First, so no turn starts in the mode while the rest is done.
    revokeFullAccess(conversationId, participantId);
    try {
      const conversation = { id: conversationId, kind: "chat", messages: [], metadata: {} } as unknown as Conversation;
      await this.chat.store.withSavedChat(conversation, async () => {
        const member = chatParticipants(conversation).find((participant) => participant.id === participantId);
        // Turned on again meanwhile, or already in another mode.
        if (!member || !isFullAccess(member) || hasFullAccess(conversationId, participantId)) return;
        const stopped = this.chat.claudeModes.stopMemberReplies(conversation, participantId);
        const was = chatAccessModeSet(member.kind).options.find((option) => option.agentMode === "full-access")?.label ?? "Full Access";
        const text = `@${member.handle} is back in ${askingAccessLabel(member.kind)}: ${was} lasts ${FULL_ACCESS_LIMIT_MINUTES} minutes and ends when the app restarts.${stopped ? " Its reply was stopped." : ""}`;
        conversation.metadata = {
          ...conversation.metadata,
          participants: chatParticipants(conversation).map((participant) => participant.id === participantId ? inAskingMode(participant) : participant)
        };
        addConversationWarning(conversation, text);
        conversation.messages.push(createChatMessage("system", text, undefined, { threadId: "system" }));
        conversation.updatedAt = new Date().toISOString();
        await this.chat.store.saveConversation(conversation);
      });
      // Its process was started never asking: the next message starts another.
      await this.chat.agentEnvironment.closeWarmAgentsForParticipant(conversationId, participantId, "user-restart");
      await this.deps.debugLogs.write("chat.full-access.ended", { conversationId, participantId });
    } catch (error) {
      // It stays without its lease, so it runs asking whatever was saved.
      await this.deps.debugLogs.write("chat.full-access.end-failed", {
        conversationId, participantId, message: error instanceof Error ? error.message : String(error)
      }).catch(() => undefined);
    } finally {
      this.ending.delete(key);
    }
  }
}
