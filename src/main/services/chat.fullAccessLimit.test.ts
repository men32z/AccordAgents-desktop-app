import assert from "node:assert/strict";
import test from "node:test";
import { defaultChatAgentPermissions } from "../../shared/agentPermissions";
import { applyChatAccessOptionById, chatAccessModeSet } from "../../shared/chatAccessModes";
import { normalizeCliStartDefaults } from "../../shared/cliStartDefaults";
import { FULL_ACCESS_LIMIT_MS, askingAccess } from "../../shared/fullAccessLimit";
import type { ChatParticipant, ChatProviderKind } from "../../shared/types";
import { grantFullAccess, hasFullAccess, revokeFullAccess } from "./chat/approvals/fullAccessLeases";
import { chatParts } from "./chat/test/chatParts";
import { chatConversation, chatParticipant, testService, waitFor } from "./chat/test/permissionFixtures";

const KINDS: ChatProviderKind[] = ["claude-code", "codex-cli", "gemini-cli", "grok-cli"];
const neverAsking = (kind: ChatProviderKind) => chatAccessModeSet(kind).options.find((option) => option.agentMode === "full-access")!;

function chatWith(kind: ChatProviderKind, agentMode: "default" | "full-access", run?: (options: any, signal?: AbortSignal) => Promise<void>) {
  const member: ChatParticipant = { ...chatParticipant(kind), ...applyChatAccessOptionById(kind, agentMode === "full-access" ? neverAsking(kind).id : undefined, defaultChatAgentPermissions()) };
  const modes: string[] = [];
  const h = testService({
    conversation: chatConversation([member]),
    run: async (participant, _prompt, _repoPath, _diffMode, _kind, signal, options) => {
      modes.push((options as any).agentMode);
      await run?.(options, signal);
      return { participant, ok: true, content: "ok", durationMs: 1 };
    }
  });
  chatParts(h.service).chatHistory.ensureHistoryFiles = async () => h.tempRoot;
  revokeFullAccess(h.storage.current.id, member.id);
  const saved = (): ChatParticipant => (h.storage.current.metadata.participants as ChatParticipant[])[0]!;
  return { ...h, id: h.storage.current.id, member, modes, saved };
}

test("a never-asking mode is never what a CLI starts in, and each CLI has a mode that asks to go back to", () => {
  for (const kind of KINDS) {
    assert.equal(normalizeCliStartDefaults({ access: neverAsking(kind).id, model: "m" }, kind)?.access, undefined, kind);
    assert.equal(askingAccess(kind, defaultChatAgentPermissions()).agentMode, "default", kind);
  }
});

test("a chat saved in a never-asking mode runs asking after a restart, and is saved so", async () => {
  for (const kind of KINDS) {
    const h = chatWith(kind, "full-access");
    await h.service.sendMessage({ conversationId: h.id, content: `@${h.member.handle} go on` });
    await waitFor(() => h.modes.length === 1);
    assert.deepEqual(h.modes, ["default"], kind);
    await waitFor(() => h.saved().agentMode === "default");
  }
});

test("turned on by the User it runs never asking until its time is over; then its reply is stopped and it asks again", async () => {
  for (const kind of KINDS) {
    let stopped = false;
    const h = chatWith(kind, "default", (_options, signal) => new Promise((resolve) => {
      signal?.addEventListener("abort", () => { stopped = true; resolve(); });
    }));
    const before = Date.now();
    await h.service.updateParticipantRuntime({ conversationId: h.id, participantId: h.member.id, agentMode: "full-access" });
    const until = Date.parse(h.saved().fullAccessUntil ?? "");
    assert.ok(until >= before + FULL_ACCESS_LIMIT_MS && until <= Date.now() + FULL_ACCESS_LIMIT_MS, kind);

    await h.service.sendMessage({ conversationId: h.id, content: `@${h.member.handle} go on` });
    await waitFor(() => h.modes.length === 1);
    assert.deepEqual(h.modes, ["full-access"], kind);

    await chatParts(h.service).fullAccessLimit.endExpired(until - 1);
    assert.deepEqual([h.saved().agentMode, stopped], ["full-access", false], `${kind}: not a moment early`);
    await chatParts(h.service).fullAccessLimit.endExpired(until);
    await waitFor(() => stopped && h.saved().agentMode === "default");
    assert.equal(h.saved().fullAccessUntil, undefined);
    assert.equal(hasFullAccess(h.id, h.member.id), false);
    assert.ok((h.storage.current.metadata.warnings ?? []).some((line: string) => line.includes("lasts 30 minutes") && line.includes("Its reply was stopped.")), kind);
  }
});

test("another setting changed meanwhile does not give it more time; leaving the mode ends it at once", async () => {
  const h = chatWith("claude-code", "default");
  const change = (patch: object) => h.service.updateParticipantRuntime({ conversationId: h.id, participantId: h.member.id, ...patch });
  await change({ agentMode: "full-access" });
  const until = h.saved().fullAccessUntil;
  await new Promise((resolve) => setTimeout(resolve, 5));
  await change({ model: "other" });
  await change({ agentMode: "full-access" });
  assert.equal(h.saved().fullAccessUntil, until);
  await change({ agentMode: "default" });
  assert.deepEqual([h.saved().fullAccessUntil, hasFullAccess(h.id, h.member.id)], [undefined, false]);
});

test("a lease is over at its time whether or not anything ended it", () => {
  const until = Date.parse(grantFullAccess("chat", "member", 1_000));
  assert.deepEqual([hasFullAccess("chat", "member", until - 1), hasFullAccess("chat", "member", until)], [true, false]);
  revokeFullAccess("chat", "member");
});
