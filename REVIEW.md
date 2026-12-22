# Review instructions

Failure in this repo means that a check passes in a consumer's repo when it should fail: a rule goes silent, a failed step is reported as a pass, or a published tarball lacks a file. A finding that can cause it is always Important.

- A claim about behavior needs a file and a line as evidence.
- When a bug is one case of a pattern, say so and list the other cases, so every one gets fixed.
- When the Oxlint config changes, check that a test sees each changed rule report.
- Skip lockfiles and anything `pnpm check` already checks.
- Style and naming are Nits: report at most five, and they never block a merge.
