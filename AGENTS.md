# Project working rules

The original Incubyte assessment and the user's current phase request take priority.

PostgreSQL is the selected database. Keep development and test databases separate and never run destructive tests against the development database.

- Keep code simple, minimal, readable, and maintainable. Apply KISS, YAGNI, DRY, and practical SOLID principles without extra abstractions.
- Implement only the current phase. Install libraries only when required. Use clear names and comments only when the reasoning needs explanation.
- Follow genuine red, green, and refactor TDD. Run tests at each stage and record real results in descriptive local commits.
- Add `Co-authored-by: OpenAI Codex <AI@users.noreply.github.com>` to every AI-assisted commit, with the requested blank lines before the trailer.
- Update documentation with implementation. Do not invent data, test results, Git history, or AI usage records.
- Preserve complete original AI conversations in their exported or saved form when available. Do not substitute summaries for transcripts.
- Do not push to GitHub without explicit approval.
