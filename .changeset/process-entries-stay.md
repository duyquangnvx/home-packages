---
"@duyquangnvx/repo-check": minor
---

The Oxlint config keeps its entries for `process` when a repo sets `no-restricted-imports` or `no-restricted-properties` itself. Before, the repo's setting replaced them, in `rules` and in `overrides`, and a severity alone (`"warn"`) left the rule with nothing to report. The repo's own entries now hold in `src/modules/env/` too.

To upgrade, delete the entries for `process` and `globalThis` that you copied into these rules. An entry of the same name still replaces the base's, to give your own message, and `"off"` in `rules` still drops them all, for an override that turns the rule on as well. Move code that now fails to `src/modules/env/`.
