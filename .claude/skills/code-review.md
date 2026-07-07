# Code Review

Review the current working diff (or a specified PR) for correctness bugs, style issues, and improvement opportunities specific to this project.

## Instructions

1. **Determine the diff to review:**
   - If a PR number or URL is provided, fetch it with `gh pr diff <number>`.
   - Otherwise, review the current working tree diff: `git diff` (unstaged) and `git diff --cached` (staged). If both are empty, diff the current branch against `master`.

2. **Analyze the changes** across these dimensions, in priority order:
   - **Correctness:** Logic errors, off-by-ones, race conditions (especially with gevent), missing error handling at system boundaries, broken async/greenlet patterns.
   - **Security:** Command injection, XSS in web UI, unsafe deserialization (msgpack/ZeroMQ payloads), credential leaks.
   - **Performance:** Unnecessary allocations in hot paths (stats collection, request hooks), blocking calls in gevent context, N+1 patterns in Flask endpoints.
   - **Style & conventions:** Adherence to ruff rules (line length 120, py310 target), proper import ordering (locust first for monkey-patching), TypeScript strict mode compliance.
   - **Tests:** Whether new logic has test coverage, whether existing tests need updating.

3. **For each finding**, report:
   - File and line number
   - Severity: `error` (will break at runtime), `warning` (likely bug or significant issue), `suggestion` (improvement)
   - A concise description of the problem
   - A suggested fix (code snippet when helpful)

4. **Output format:**
   - Group findings by file.
   - Lead with a 1-2 sentence summary of the overall change quality.
   - If there are no issues, say so explicitly — don't invent problems.

## Project-specific checks

- Verify gevent compatibility: no blocking I/O calls (e.g., `time.sleep` instead of `gevent.sleep`), no thread-unsafe patterns in greenlet context.
- Flask routes: check for proper authentication decorators where needed.
- ZeroMQ/msgpack: ensure proper serialization boundaries, no trusting of remote payloads without validation.
- Frontend: verify Redux state mutations use RTK's immer pattern, not direct mutation.
- Stats: hot-path code in `stats.py` or request event handlers should avoid unnecessary object creation.

## Example invocation

```
/code-review
/code-review 3398
```
