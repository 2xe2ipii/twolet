## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `2xe2ipii/twolet`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Worktrees & checks

When creating a git worktree, run `./scripts/worktree-setup.sh <worktree-path>` to symlink `node_modules` so `npm run check` and `npm run build` work without reinstalling.

### Code review standards

Judgement-call review rules live in `CODING_STANDARDS.md`.
