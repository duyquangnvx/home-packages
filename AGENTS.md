# Agent instructions

Small tooling packages that several repos share, one folder each in `packages/`.

- A file becomes a package here only when several repos use it unchanged and it still changes. A shared repo is no reason to make more packages, and products keep their own repos.
- The repo is public: nothing in it names a private repo or an employer. `tests/public.test.ts` catches only this owner's repos and paths of one machine.
- CI runs `pnpm check`, the merge gate, on every pull request: run it locally only to reproduce a red pipeline.
- Before writing code, read [CODING_STANDARDS.md](CODING_STANDARDS.md).
- Write a Changeset for each user-visible change, with the bump and text the [Conventions](https://github.com/duyquangnvx/workflows#conventions) ask for.

## Autonomy

A: The user approves the spec and every merge.

## Verify

- `pnpm test`: the commands and the Oxlint config of `repo-check` in temporary repos, with the real tools.
- `pnpm test:tarball`: the packed `repo-check` in new repos; needs the network.
- `pnpm release:setup`: which release setup on GitHub and npm is missing; read-only without `--apply`.
