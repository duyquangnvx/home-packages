---
"@duyquangnvx/repo-check": patch
---

`repo-check-modules` prints the shortest of the cycles that share a Module, with the number of others it found and the names of all their Modules. It printed every one, so a single import in the wrong direction could fill hundreds of lines.
