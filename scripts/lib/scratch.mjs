// The environment for git in a scratch repository that a test makes (scripts/check-boundary.mjs,
// scripts/check-pre-push.mjs, scripts/coverage.mjs).
//
// A hook of a linked worktree hands its GIT_DIR and GIT_INDEX_FILE down, and they win over `git -C
// <dir>` and over the working directory: on 2026-12-18 a test's `git init` and commits, run by the
// pre-push hook, landed in the real repository and set core.bare in the configuration every
// worktree shares. So a scratch repository never inherits a GIT_ variable.
// scripts/check-boundary.mjs plants that trap, and refuses a script that runs `git init` without this.
export function scratchEnv(extra = {}) {
  const inherited = Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'));
  return { ...Object.fromEntries(inherited), ...extra };
}
