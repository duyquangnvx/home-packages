---
"@duyquangnvx/repo-check": minor
---

**`repo-check-modules`** fails on a cycle between Modules and names the imports that make it. The lint compares files, so it passed when two Modules needed each other through different files, though the README said "without cycles". It does not see `import()` either; this command does.

To use it, add the script `"modules": "repo-check-modules"` and the step `modules` to `check` and `check:fast`. It needs a TypeScript other than 7.0. Nothing changes for a repo that does not add it.
