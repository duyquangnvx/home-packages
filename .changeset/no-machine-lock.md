---
"@duyquangnvx/repo-check": minor
---

`repo-check` no longer looks for `~/.agents/home/scripts/machine-lock.ts`, and starts without waiting for another check. Nothing changes on a machine without that file. Where it exists, checks no longer wait for each other: delete the file, or start `repo-check` through it yourself.
