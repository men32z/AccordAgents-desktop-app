import assert from "node:assert/strict";
import { test } from "node:test";
import { agentMentionRoute } from "./agentMentions";
import type { ChatProviderKind } from "./types";

const member = (id: string, handle: string, kind: ChatProviderKind) => ({ id, handle, kind });
const MAIN = member("m", "main", "codex-cli");

test("an agent that is not in the chat joins it", () => {
  assert.deepEqual(agentMentionRoute("@claude opina", [MAIN], "m"), { memberIds: [], newKinds: ["claude-code"], all: false });
  assert.deepEqual(agentMentionRoute("hola @Claude, @antigravity.", [MAIN], "m")?.newKinds, ["claude-code", "gemini-cli"]);
});

test("an agent in the chat is asked under its CLI's name, the main session too", () => {
  const members = [MAIN, member("c", "claude-2", "claude-code"), member("g", "gemini", "gemini-cli")];
  assert.deepEqual(agentMentionRoute("@claude @antigravity @codex", members, "m"), { memberIds: ["c", "g", "m"], newKinds: [], all: false });
});

test("a member's own handle wins over a CLI's name", () => {
  assert.deepEqual(agentMentionRoute("@codex", [MAIN, member("x", "codex", "codex-cli")], "m")?.memberIds, ["x"]);
});

test("@all asks the main session and one member of each CLI", () => {
  const members = [MAIN, member("c", "claude", "claude-code"), member("c2", "claude-2", "claude-code")];
  assert.deepEqual(agentMentionRoute("ideas? @all", members, "m"), { memberIds: ["m", "c"], newKinds: [], all: true });
});

test("anything else goes to the main session as always", () => {
  for (const text of ["hola", "a@claude.ai", "@claude.ai", "@types/node", "npm i @claude/sdk", "`@claude`", "```\n@all\n```", "@nadie"]) {
    assert.equal(agentMentionRoute(text, [MAIN], "m"), undefined, text);
  }
});
