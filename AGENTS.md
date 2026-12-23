## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `2xe2ipii/twolet`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Worktrees & checks

When creating a git worktree, run `./scripts/worktree-setup.sh <worktree-path>` to symlink `node_modules` so `npm run check` and `npm run build` work without reinstalling.

### Browser test

`npm run test:browser` plays whole Matches in real browsers and checks every sound (about a minute). CI runs it on each pull request; the pre-commit hook doesn't, so run it yourself after changing a screen, a sound or the Match flow. First time: `cd client && npx playwright install --only-shell chromium`. Screenshots of every screen land in `client/.browser-test/results/`.

### Code review standards

Judgement-call review rules live in `CODING_STANDARDS.md`.
