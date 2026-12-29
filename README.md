# home-packages

Small tooling packages shared by several repos.

| Package                                          | What it is                                                           |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| [`@duyquangnvx/repo-check`](packages/repo-check) | A check runner, a Stop hook for Claude Code and a base Oxlint config |

## Develop

Needs Node 26 (22.18 or newer works with a warning) and pnpm.

```sh
pnpm install
pnpm check   # format, typecheck, lint, Module cycles, knip, tests, and the packed tarball in new repos
```
