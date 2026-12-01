---
description: Write a short handoff of this session to a file, so a fresh (cheaper) session can continue from it.
---

Write a handoff for this session to `.opencode/handoffs/<UTC date and time>-<topic>.md` in the project directory (take the time from `date -u +%Y%m%d-%H%M`). If the folder does not exist, create it with a `.gitignore` containing the single line `*`, so git never shows or commits handoffs. At most 60 lines, with these sections:

- **Objective**: what we are trying to achieve, in two sentences.
- **Done**: what changed, with files, commits and test results.
- **Next**: the next concrete steps, in order.
- **Decisions**: choices made and why, so they are not reopened.
- **Context**: the files, line ranges and commands the next session needs, and nothing else.

Then reply with only the path and: "Start a new session and attach this file." $ARGUMENTS
