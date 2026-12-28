---
"@duyquangnvx/repo-check": minor
---

Three checks for what passed in silence before.

- **`repo-check-types`** typechecks each tsconfig it is given and fails on a TypeScript file none of them reads. Use it as the `typecheck` script in place of `tsc --noEmit`.
- **`owners`**, an option of the Oxlint config, lets only one Module import a package or a Node built-in, its subpaths and the `node:` prefix included.
- **`repo-check/real-file-name`** reports an import of `./x.js` where only `x.ts` exists, on which Node fails.

The Oxlint config also takes `jsPlugins` and `ignorePatterns`, so a repo with its own rules or generated code no longer spreads the result.

To upgrade, rename such imports to the real file, or set `"repo-check/real-file-name": "off"` in `rules` when your build emits them unchanged.
