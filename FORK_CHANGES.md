# What this fork changes

Based on [AccordAgents](https://github.com/juliakrivchikova/AccordAgents-desktop-app)
v1.11.22 (Apache-2.0). Everything not listed here works as in the original.

## Nothing is reported

- The Sentry SDK and the crash and usage reports it sent are removed
  (`src/main/services/crashReporting.ts` is now an empty stand-in), with their
  switch in Settings.
- `src/main/services/noReporting.test.ts` fails if a reporting SDK comes back.
- The app never looks for or installs updates (`appUpdater.ts`).

The agents still talk to their own providers (Anthropic, OpenAI, Google, xAI)
with your accounts.

## Modes that never ask for permission are temporary

Bypass permissions (Claude), Full Access (Codex), Skip permissions
(Antigravity) and Always-approve (Grok):

- are never a default, in Settings or in a new chat;
- are turned on for one member in one chat, after a confirmation;
- last 30 minutes. Then the member goes back to asking, a reply still running
  is stopped, and the chat says so;
- end when the app closes: the permission is kept in memory only, so a chat
  saved in one of these modes opens asking.

Where: `src/shared/fullAccessLimit.ts` (the duration),
`src/main/services/chat/approvals/fullAccessLeases.ts` (who has it, until when)
and `fullAccessLimit.ts` beside it (ends it). Tests:
`src/main/services/chat.fullAccessLimit.test.ts`.

## Antigravity no longer skips permissions unasked

In some cases its Auto mode, or a granted file write, started the CLI with
`--dangerously-skip-permissions`. Only Skip permissions does now
(`geminiExec.ts`, `antigravityAcp.ts`).

## Agents answer when they are named

- In a chat with a main session, a message on the main timeline that names
  `@claude`, `@codex`, `@antigravity` (or `@gemini`) or `@grok` goes to that
  agent, not to the main session. If it is not in the chat it joins first, with
  the main session's rights at most and never in a mode that does not ask.
- `@all` asks the main session and one member of every ready agent.
- Their replies are on the main timeline, under their names, and in their own
  sessions.
- Typing `@` offers the agents, in an open chat and in New chat.

Where: `src/shared/agentMentions.ts` (who is named), `messageSending.ts`
(`routedToNamedAgents`), `delegation.ts` (`prepareMentionedMembers`),
`agent-mention-options.tsx` (the list) and `mainSession.ts` (`askedOnMain`).

## Claude's usage waits after a refused read

When Claude Code answers without its limits (usually a 429 from Anthropic), the
app keeps the last figures, says so and reads again after 15 minutes instead
of seconds (`cliAgents/usage/planUsage.ts`).

## Dependencies

- Electron 31 → 44, with `cross-spawn`, `ws` and others updated for security
  advisories. The re-signing step Electron 31 needed on macOS is gone.
- The repository's Claude Code settings no longer pre-approve `gh pr merge`.

## Known

- `npm audit` still lists advisories in build tools (not in what the app
  ships). Resolve them before distributing installers.
- No installers are published for this fork; run it from source.
