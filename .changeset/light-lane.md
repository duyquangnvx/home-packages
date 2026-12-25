---
"@duyquangnvx/repo-check": minor
---

A check without tests no longer waits for one that runs them. When every step is one of `build`, `format:check`, `knip`, `lint` and `typecheck`, `repo-check` takes the `--light` lane of the machine lock.

Where `~/.agents/home/scripts/machine-lock.ts` exists, update it first: a version without `--light` cannot start the check. Without that file nothing changes.
