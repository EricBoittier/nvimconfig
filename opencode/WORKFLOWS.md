# OpenCode: cheap, understandable workflows

## What costs money

Every step re-sends the whole conversation, so a session costs about
steps × context size × price. Cached input costs 5 to 10% of the normal input price,
but after a pause of a few minutes the cache can be gone, and the next step bills the
whole context at the full price.

## Which agent (Tab switches the primary agent)

- `lean`: everyday work. Gemini 3.8 Flash does the steps (60 at most per message); it
  asks the `advisor` before multi-file or API changes, after two failed attempts, and
  before calling a task done.
- `advisor`: subagent on Gemini 4 Neon with a fresh context, 8 steps, read-only. Answers
  in at most 200 words: decision, plan, risks, how to verify. Ask it yourself with
  `/advise <question, with file:line ranges>`.
- `build`: OpenCode's default, on whatever `/models` selects. Use it when the whole task
  needs a strong model.
- `reviewer`: read-only review, 120 steps at most; `/review <PR number, ref or nothing>`.
  A large diff takes many steps to read, at 400 lines per tool result: GROMACS #23's
  6,199 lines are 16 reads before any context.

## Habits

1. One task per session.
2. Once the context passes about 150k (sidebar), or the task is done: `/handoff`, then a
   new session with the handoff file attached. Handoffs go to `.opencode/handoffs/` in
   the project, which ignores itself in git, so they never end up in a commit.
3. Don't come back to a large idle session; hand off first.
4. Ask for the end of long outputs (`tail`, `grep`), not the whole thing.

## Checking spend

- `oc-cost` (linked by `install.sh`; makes no model calls): spend by day, model and
  session, with average and maximum context and cache misses. `oc-cost --days 30 --top 20`.
- `opencode stats --days 7 --cost --models`.
- Spend limits: Google AI Studio and the Anthropic Console.

## Settings in `opencode.jsonc` that save money

- `tool_output`: 400 lines or 20 kB per tool result; longer output is saved to disk for
  the agent to read in pieces.
- Model `limit.context` of 200k (100k for Claude Haiku 5.5) on the 1M-token models, so
  automatic compaction starts near 170k instead of 850k. Gemini 3.1 Pro doubles its
  price above 200k; Claude Haiku 5.5 quintuples it above 100k.
- `warming` stays off: Gemini's cache was lost after pauses of 1.5 to 3 minutes, before
  the 4-minute keep-alive would fire, and each keep-alive reads the whole context.

## Prices

USD per million tokens, from the models.dev catalogue OpenCode uses (1 Dec 2026), as
input / output / cached input:

- `google/gemini-3.8-flash`: 0.75 / 3.75 / 0.075
- `google/gemini-3.1-pro-preview`: 2 / 12 / 0.20 (4 / 18 / 0.40 above 200k)
- `google/gemini-4-neon`: 3 / 15 / 0.15
- `anthropic/claude-haiku-5-5`: 0.10 / 0.50 / 0.01 (0.50 / 2.50 / 0.05 above 100k)
- `anthropic/claude-sonnet-5-5`: 2 / 10 / 0.10
- `anthropic/claude-opus-5-5`: 4 / 20 / 0.20

## Not verified yet

- That the `limit` override moves compaction: the context percentage in the sidebar
  should be relative to 200k on these models.
- Whether `lean` plus `advisor` holds up against `build` on real tasks.
- `~/metawork/opencode.jsonc` sets `shell` to a path that exists only on the Nobara PC,
  so shell commands may fail in `~/metawork` projects on the MacBook.
