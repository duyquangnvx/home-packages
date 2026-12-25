# @duyquangnvx/repo-check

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
