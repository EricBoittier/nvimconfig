---
description: Review uncommitted changes, a commit, or a PR using the read-only reviewer agent.
agent: reviewer
subagent: true
---

Review `$ARGUMENTS` (if empty, review uncommitted changes via `git status`, `git diff`, and `git diff --cached`):

1. Determine the diff target:
   - Empty: inspect `git status -s`, `git diff`, and `git diff --cached`.
   - PR number (digits): resolve the target GitHub repo (prefer `upstream` remote if present, else default `gh` repo) and inspect via `gh pr view` and `gh pr diff`.
   - Git ref or range: inspect via `git show` or `git diff`.
2. Report findings ranked by severity (`HIGH`, `MED`, `LOW`) with exact `path:line` references, focusing on bugs, edge cases, API/ABI issues, resource/memory hazards, and missing tests.
3. End with a short summary of files that are mechanical or safe to skim. Do not edit files.
