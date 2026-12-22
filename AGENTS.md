# Agent instructions

A public pnpm workspace of small tooling packages that several repos share, one folder each in `packages/`. Each package versions and releases on its own.

## What belongs here

A file becomes a package here only when several repos use it unchanged and it still changes. A shared repo is no reason to make more packages. Products keep their own repos.

The repo is public: nothing in it names a private repo, an employer or a path of one machine. The one exception is `~/.agents/home/scripts/machine-lock.ts`, which `repo-check` documents.

## Releases

Each user-visible change comes with a Changeset (`pnpm changeset`); a change that releases nothing gets an empty one (`pnpm changeset --empty`), and a breaking one says how to upgrade. Follow the [Conventions](https://github.com/duyquangnvx/workflows#conventions).

## Autonomy

A: The user approves the spec and every merge.
