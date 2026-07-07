---
name: retro
description: Review the current session for wrong tool calls, tool misuse, excessive discovery, wrong assumptions, corrections, and repeated workflows. Propose improvements as CLAUDE.md gaps, docs gaps, skills candidates, and script/automation candidates.
---

Review the conversation history of this session. Look specifically for:

- **Wrong tool calls or tool misuse** — tools called that don't exist, wrong APIs, unnecessary retries
- **Excessive repo discovery** — redundant file reads, repeated searches for the same thing
- **Wrong assumptions** — incorrect guesses about stack, structure, conventions, or environment
- **Corrections** — what went wrong, why, and what fixed it
- **Repeated workflows** — multi-step sequences that will likely recur in future sessions

For each finding, propose improvements under these categories:

1. **CLAUDE.md gap** — information that should be documented in project instructions to prevent the mistake
2. **Docs gap** — missing user-facing documentation (only if applicable)
3. **Skills candidate** — a repeatable workflow that should become a `/skill`
4. **Script/automation candidate** — a shell script, Makefile target, or hook that would eliminate manual steps

Format the output as a numbered list of findings, each with:
- A short title
- What happened (1-2 sentences)
- Which category/categories apply and what the fix would be

End with a summary of the highest-value fixes ranked by impact.
