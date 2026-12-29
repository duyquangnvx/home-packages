# Agent instructions

A public pnpm workspace of small tooling packages that several repos share, one folder each in `packages/`. Each package versions and releases on its own.

## What belongs here

A file becomes a package here only when several repos use it unchanged and it still changes. A shared repo is no reason to make more packages. Products keep their own repos.

The repo is public: nothing in it names a private repo, an employer or a path of one machine. The one exception is `~/.agents/home/scripts/machine-lock.ts`, which `repo-check` documents.

## Commands

- `pnpm check`: the merge gate, which CI runs on every pull request, so run it locally only to reproduce a red pipeline. Its last line is the verdict, `RESULT: PASS` or `RESULT: FAIL (<failed checks>)`.
- `pnpm check:fast`: typecheck, lint and the check for Module cycles, which the Stop hook runs when an agent finishes with changes.
- `pnpm test <file>`: run one test file.
- `pnpm test:tarball`: build and pack each package, then use the tarball in new repos; needs the network.

The scripts and `oxlint.config.ts` run `repo-check` from its source, so its own checks prove it and need no build.

## Coding standards

Follow [CODING_STANDARDS.md](CODING_STANDARDS.md).

## Releases

Each user-visible change comes with a Changeset (`pnpm changeset`); a change that releases nothing gets an empty one (`pnpm changeset --empty`), and a breaking one says how to upgrade. Follow the [Conventions](https://github.com/duyquangnvx/workflows#conventions).

## Autonomy

A: The user approves the spec and every merge.

## Verify

- `pnpm test`: runs the commands and the Oxlint config of `repo-check` in temporary repos, with the real Oxlint, Vitest, pnpm and git.
- `pnpm test:tarball`: the packed `repo-check` in a repo with Oxlint and in one with Vite+.
- `bash <(gh api 'repos/duyquangnvx/workflows/contents/scripts/setup-consumer.sh?ref=v1' -H 'Accept: application/vnd.github.raw')`: reports which release setup steps on GitHub and npm are still missing; read-only without `--apply`.
