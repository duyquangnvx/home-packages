# @duyquangnvx/repo-check

What a TypeScript repo needs to check itself: one command that runs its checks and says what failed, a typecheck that names the files it never read, a check for cycles between Modules, a Stop hook for Claude Code, and a base Oxlint config. It has no config file and writes nothing into your repo.

```sh
pnpm add -D @duyquangnvx/repo-check oxlint oxlint-tsgolint
```

Needs Node 22.18 or newer and pnpm. Your repo picks the versions of `oxlint` and `oxlint-tsgolint`. pnpm also installs `eslint`, a peer dependency of `eslint-plugin-boundaries`; nothing runs it.

## `repo-check`

```jsonc
// package.json
"scripts": {
  "check": "repo-check format:check typecheck lint modules knip test",
  "check:fast": "repo-check typecheck lint modules"
}
```

The arguments are scripts of the `package.json` in the current folder, run in order with pnpm. Every one runs, even after a failure. The last line is the verdict:

```text
Failures:
  lint
    src/modules/a/index.ts:1 boundaries(dependencies)
  test
    src/sum.test.ts > sum > adds

RESULT: FAIL (lint, test)
```

| Exit code | Meaning                                                                                      |
| --------- | -------------------------------------------------------------------------------------------- |
| 0         | `RESULT: PASS`                                                                               |
| 1         | `RESULT: FAIL (<steps>)`; without a `RESULT:` line, the machine lock itself failed           |
| 2         | No step, or a step that is not a package script; nothing ran, and there is no `RESULT:` line |
| 128 + n   | Stopped by signal n                                                                          |

`Failures:` lists a failed step whose script is a single command that starts with `oxlint` or `vitest`, up to 20 lines each. To do so:

- A failed `oxlint` script runs a second time, with `--format=json`.
- A `vitest` script gets a JSON reporter added on its command line, where Vitest ignores the `reporters` of its config file. Name another reporter in the script itself (`vitest run --reporter=dot`). A script with its own `--outputFile` runs unchanged and is not listed.

**Machine lock**: when `~/.agents/home/scripts/machine-lock.ts` exists, `repo-check` runs behind it, so that one check runs at a time on that machine. When every step is one of `build`, `format:check`, `knip`, `lint` and `typecheck`, it takes the lock's `--light` lane and need not wait for a check that runs tests. Elsewhere, such as in CI, it runs at once.

**Signals**: SIGINT, SIGTERM and SIGHUP go on to the running step; no other step starts, and the exit code is 128 plus the signal's number, with no `RESULT:` line. SIGKILL, and SIGTERM on Windows, cannot be caught, so they leave the running step behind.

## `repo-check-types`

`tsc` passes in silence on a file no `include` matches, and in a workspace on a package whose own `typecheck` nobody runs. This command typechecks each tsconfig it is given, `tsconfig.json` when it is given none, and fails on every TypeScript file git knows that none of them reads:

```jsonc
// package.json
"scripts": {
  "typecheck": "repo-check-types tsconfig.json apps/web/tsconfig.json packages/core/tsconfig.build.json"
}
```

```text
apps/admin/src/main.ts: no tsconfig given to repo-check-types reads this file, so nothing checks its types. …
```

It runs `tsc --noEmit` from the repo's `typescript`, so one script at the root covers every package, and a build config is checked without building. `--except=<glob>`, which may be repeated, leaves out files that are not meant to typecheck, such as fixtures. It exits with 0, with 1 on a type error or an unread file, and with 2 on an unknown option. It needs git.

## `repo-check-modules`

A Module is a folder at `src/modules/<name>/`. The lint compares files, so two Modules can need each other through different files while it stays green. This command fails on each cycle between Modules and names the imports that make it:

```jsonc
// package.json
"scripts": {
  "modules": "repo-check-modules"
}
```

```text
src/modules/a -> src/modules/b -> src/modules/a
  src/modules/a/one.ts imports src/modules/b/two.ts
  src/modules/b/four.ts imports src/modules/a/three.ts
```

One script at the root covers every package, and follows an import of a workspace package by its name. It counts the imports left at run time, `import()` and re-exports included, and leaves out imports of types alone, tests, `lint/canary/` and the files git ignores. It misses:

- an import through a `paths` alias of `tsconfig.json`, and `import x = require()`;
- a cycle that passes through a file outside the Modules, such as `src/main.ts` or `src/modules/shared.ts`;
- a workspace package whose `exports` name built files instead of its source.

It runs dependency-cruiser with the repo's `typescript`, which cannot be 7.0: that version has no API to read files with. It takes no argument, and needs git. It exits with 0, with 1 on a cycle, and with 2 when it checked nothing: no file is in a Module, or it cannot use the TypeScript it finds.

## `repo-check-stop`

A [Stop hook](https://code.claude.com/docs/en/hooks) that runs `pnpm check:fast` when Claude Code finishes with uncommitted changes. A failure sends the agent back with the end of the output; after three failed attempts in a session it gives up and lets the agent stop. Changes that passed once are not checked again.

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "cd \"$CLAUDE_PROJECT_DIR\" && node_modules/.bin/repo-check-stop",
            "timeout": 600
          }
        ]
      }
    ]
  }
}
```

## `@duyquangnvx/repo-check/oxlint`

```ts
// oxlint.config.ts
import { oxlintConfig } from "@duyquangnvx/repo-check/oxlint";

export default oxlintConfig({
  policies: [
    {
      from: { element: { type: "module", captured: { name: "client" } } },
      disallow: { to: { element: { type: "module", captured: { name: "server" } } } },
      message: "Client code cannot import the server Module.",
    },
  ],
  rules: {},
  overrides: [],
});
```

With Vite+, the same call goes under `lint` in `vite.config.ts`:

```ts
import { oxlintConfig } from "@duyquangnvx/repo-check/oxlint";
import { defineConfig } from "vite-plus";

export default defineConfig({ lint: oxlintConfig({ policies: [] }) });
```

Every option may be left out:

- `owners`: the packages and Node built-ins that only one Module imports, by its name: `{ http: ["hono"], programs: ["child_process"] }`. Subpaths, the `node:` prefix, `import()`, `require` and type-only imports are covered; `createRequire` and `process.getBuiltinModule` are not. An `allow` in `policies` exempts another file.
- `policies`: [`boundaries/dependencies` policies](https://www.jsboundaries.dev/) for this repo's layering. They follow the generic ones, and the last policy that matches wins. They see imports of packages too (`disallow: { dependency: { source: "hono" } }`).
- `rules`: replace base rules of the same name. A repo that sets `no-restricted-imports` or `no-restricted-properties` repeats the entries for `process`, or loses them.
- `overrides`: follow the base ones. An existing repo turns a rule off here for the folders it has not cleaned yet.
- `jsPlugins`: plugins with the repo's own rules, loaded beside the base ones: `["./lint/index.ts"]`. Written in TypeScript with `Plugin` and `Rule` from `@oxlint/plugins`, they pass the base's rules on untyped values.
- `ignorePatterns`: files Oxlint skips, such as generated or vendored code.

Do not pass the result through Oxlint's `extends`, which drops `settings`, and with them the boundaries.

### What it checks

- **Categories** `correctness` and `suspicious`, type-aware rules included, without `--type-aware`.
- **Escape hatches**: `any` and the unsafe uses of it, `@ts-ignore`, an empty `catch`, a skipped or focused test, a disable comment that no longer disables anything.
- **Modules**: a Module is a folder at `src/modules/<name>/`. Its Entry points are the files at its root; its subfolders are private to it. Only tests import a `tests/` folder, and tests go through Entry points and their own Module's `tests/`. Files in Modules import each other without cycles, `import()` and imports of types aside; [`repo-check-modules`](#repo-check-modules) checks for cycles between the Modules themselves.
- **Environment**: `process.env`, `globalThis.process` and imports of `process` are reported outside `src/modules/env/`, by `no-restricted-properties` and `no-restricted-imports`. They miss an alias (`const p = process`).
- **File names** (`repo-check/real-file-name`): an import of `./x.js` where only `x.ts` exists. `tsc` accepts it, and Node, which runs the source as it is, does not. A repo whose build keeps `./x.js` turns it off in `rules`.
- **Size**: 500 lines per file.
- **Comments** (`repo-check/no-comments`): only JSDoc on an export, a lint or type directive, a license header and a shebang. A comment forced by a dependency or platform goes in `lint/allowed-comments.json`, read from the folder Oxlint runs in:

  ```json
  [{ "file": "src/clock.ts", "comment": "Safari fires focus twice.", "reason": "Browser quirk." }]
  ```

Module boundaries see only an import that resolves to a file: a relative path that ends in the file's real extension, in none, or in the extension TypeScript emits for it (`./impl.js` for `impl.ts`). They miss a `paths` alias of `tsconfig.json`. A repo that adds its own `import/resolver` spreads the one in `settings` first, or loses the emitted extensions.

### Canaries

A canary is a file that breaks a rule under a disable comment. It passes while the rule reports, and fails the lint as an unused directive once the rule goes silent:

```ts
// lint/canary/src/modules/b/index.ts
// oxlint-disable-next-line boundaries/dependencies
export { impl } from "../a/lib/impl.ts";
```
