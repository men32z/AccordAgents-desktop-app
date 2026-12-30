import assert from "node:assert/strict";
import test from "node:test";

import { buildSessionsViewIndex, isMainTimelineMessage, memberSessionMessages } from "../../shared/mainSession";
import type { ChatMessage, Conversation } from "../../shared/types";
import { mainSession, mainSessionChat, member, participantsOf, testService, waitFor } from "./chat/test/mainSessionFixtures";

// Fork: naming an agent on the main timeline asks it, not the main session.

function chat(extra: ReturnType<typeof member>[] = [], main = mainSession("codex-cli")): Conversation {
  return { ...mainSessionChat([main, ...extra], {}), repoPath: "/work/app" };
}

const send = (service: ReturnType<typeof testService>["service"], content: string, mentionAgents = true) =>
  service.sendMessage({ conversationId: "conversation-1", content, targetParticipantIds: ["main-id"], mentionAgents });

const sentMessage = (current: Conversation, content: string): ChatMessage =>
  current.messages.find((message) => message.role === "user" && message.content === content)!;

test("@claude joins the chat and answers itself, on the main timeline and in its own session", async () => {
  const { service, storage, runs } = testService({ conversation: chat() });
  await send(service, "@claude dile por qué");
  await waitFor(() => runs.length > 0);
  const [claude, ...rest] = participantsOf(storage.current).filter((participant) => participant.id !== "main-id");
  assert.equal(rest.length, 0);
  assert.equal(claude!.kind, "claude-code");
  assert.equal(claude!.handle, "claude");
  assert.equal(claude!.taskTitle, "Claude Code", "what the sessions view calls it");
  assert.equal(claude!.delegatedByParticipantId, "main-id", "held to the main session's rights");
  assert.notEqual(claude!.agentMode, "full-access");
  assert.deepEqual(runs.map((run) => run.participant.id), [claude!.id], "the main session is not asked");
  assert.ok(storage.current.messages.some((message: ChatMessage) => message.content === "Added @claude to the chat."));

  const reply = (): ChatMessage | undefined => storage.current.messages.find((message: ChatMessage) => message.participantId === claude!.id);
  await waitFor(() => reply()?.status === "done");
  const index = buildSessionsViewIndex(storage.current.messages, "main-id");
  assert.ok(isMainTimelineMessage(sentMessage(storage.current, "@claude dile por qué"), index));
  assert.ok(isMainTimelineMessage(reply()!, index));
  assert.ok(memberSessionMessages(storage.current.messages, claude!.id, index).includes(reply()!));

  await send(service, "@claude otra vez");
  await waitFor(() => runs.length === 2);
  assert.equal(participantsOf(storage.current).length, 2, "it joins once");
});

test("@all asks the main session and every agent ready here", async () => {
  const { service, storage, runs } = testService({ conversation: chat() });
  await send(service, "ideas? @all");
  await waitFor(() => runs.length === participantsOf(storage.current).length);
  const kinds = participantsOf(storage.current).map((participant) => participant.kind);
  assert.equal(new Set(kinds).size, kinds.length, "one member for each CLI");
  assert.ok(kinds.includes("claude-code") && kinds.includes("codex-cli"));
  assert.ok(runs.some((run) => run.participant.id === "main-id"));
});

test("no agent named, or a member's panel: only the main session, as before", async () => {
  const { service, storage, runs } = testService({ conversation: chat() });
  await send(service, "escribe a@claude.ai y usa @types/node");
  await send(service, "@claude", false);
  await waitFor(() => runs.length === 2);
  assert.ok(runs.every((run) => run.participant.id === "main-id"));
  assert.equal(participantsOf(storage.current).length, 1);
  assert.equal(sentMessage(storage.current, "@claude").metadata?.askedOnMain, undefined);
});

test("an agent joins asking even when the main session never asks", async () => {
  const { service, storage, runs } = testService({ conversation: chat([], mainSession("codex-cli", { agentMode: "full-access" })) });
  await send(service, "@claude hola");
  await waitFor(() => runs.length > 0);
  assert.notEqual(runs[0]!.participant.kind, "codex-cli");
  await waitFor(() => participantsOf(storage.current).every((participant) => participant.agentMode !== "full-access"));
});
