# @duyquangnvx/repo-check

## 0.6.0

### Minor Changes

- ee1cd54: The Oxlint config keeps its entries for `process` when a repo sets `no-restricted-imports` or `no-restricted-properties` itself. Before, the repo's setting replaced them, in `rules` and in `overrides`, and a severity alone (`"warn"`) left the rule with nothing to report. The repo's own entries now hold in `src/modules/env/` too.

  To upgrade, delete the entries for `process` and `globalThis` that you copied into these rules. An entry of the same name still replaces the base's, to give your own message, and `"off"` in `rules` still drops them all, for an override that turns the rule on as well. Move code that now fails to `src/modules/env/`.

## 0.5.2

### Patch Changes

- 7a04f8f: An error about a malformed `package.json`, `lint/allowed-comments.json` or Stop hook input names the file or input and each field that does not match.

## 0.5.1

### Patch Changes

- 3232497: `repo-check-modules` prints the shortest of the cycles that share a Module, with the number of others it found and the names of all their Modules. It printed every one, so a single import in the wrong direction could fill hundreds of lines.

## 0.5.0

### Minor Changes

- 42cc378: **`repo-check-modules`** fails on a cycle between Modules and names the imports that make it. The lint compares files, so it passed when two Modules needed each other through different files, though the README said "without cycles". It does not see `import()` either; this command does.

  To use it, add the script `"modules": "repo-check-modules"` and the step `modules` to `check` and `check:fast`. It needs a TypeScript other than 7.0. Nothing changes for a repo that does not add it.

- 2fc11db: `repo-check` no longer looks for `~/.agents/home/scripts/machine-lock.ts`, and starts without waiting for another check. Nothing changes on a machine without that file. Where it exists, checks no longer wait for each other: delete the file, or start `repo-check` through it yourself.

## 0.4.0

### Minor Changes

- a83fe99: Three checks for what passed in silence before.

  - **`repo-check-types`** typechecks each tsconfig it is given and fails on a TypeScript file none of them reads. Use it as the `typecheck` script in place of `tsc --noEmit`.
  - **`owners`**, an option of the Oxlint config, lets only one Module import a package or a Node built-in, its subpaths and the `node:` prefix included.
  - **`repo-check/real-file-name`** reports an import of `./x.js` where only `x.ts` exists, on which Node fails.

  The Oxlint config also takes `jsPlugins` and `ignorePatterns`, so a repo with its own rules or generated code no longer spreads the result.

  To upgrade, rename such imports to the real file, or set `"repo-check/real-file-name": "off"` in `rules` when your build emits them unchanged.

## 0.3.0

### Minor Changes

- d84628d: A check without tests no longer waits for one that runs them. When every step is one of `build`, `format:check`, `knip`, `lint` and `typecheck`, `repo-check` takes the `--light` lane of the machine lock.

  Where `~/.agents/home/scripts/machine-lock.ts` exists, update it first: a version without `--light` cannot start the check. Without that file nothing changes.

## 0.2.0

### Minor Changes

- 52da78b: The Oxlint config closes two gaps and has a clearer message.

  - **Module boundaries** now see `./impl.js` that stands for `impl.ts`, and the same for `.jsx`, `.mjs` and `.cjs`.
  - **Environment**: `const { env } = process` and `globalThis.process` are reported too. `no-restricted-properties` does this in place of `node/no-process-env`.
  - **The message** on `process` also tells a library to take its configuration from the caller.

  To upgrade, rename `node/no-process-env` to `no-restricted-properties` in your `overrides` and disable comments. If you set `no-restricted-properties` yourself, repeat the entries for `process` and `globalThis`. If you set your own `import/resolver`, spread the one from the config's `settings` first.

## 0.1.0

### Minor Changes

- 8e0859a: First release: `repo-check` runs package scripts and names what failed, `repo-check-stop` is a Stop hook for Claude Code, and `@duyquangnvx/repo-check/oxlint` builds the shared Oxlint config.
