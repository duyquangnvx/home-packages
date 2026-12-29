import { cruise, getAvailableTranspilers } from "dependency-cruiser";
import { z } from "zod";

const MODULE = /^((?:.*?\/)?src\/modules\/[^/]+)(?:\/|$)/u;
const ROOT = /^((?:.*?\/)?src\/modules)\/[^/]+\//u;
const MODULE_FILES = "(^|/)src/modules/[^/]+/";
const MODULE_FOLDER = "(^|/)src/modules/[^/]+$";
const TEST_FILES = "(^|/)src/modules/([^/]+/tests/|.*[.]test[.]tsx?$)";

const NO_FILE =
  "expected TypeScript files in a folder src/modules/<name>/ under the current one, found none, so it checked nothing. Run it from the root of the repo.";

const resultSchema = z.object({
  modules: z.array(
    z.object({
      source: z.string(),
      dependencies: z.array(z.object({ resolved: z.string() })),
    }),
  ),
  summary: z.object({
    violations: z.array(z.object({ cycle: z.array(z.object({ name: z.string() })) })),
  }),
});

type Import = { readonly from: string; readonly to: string };
export type Cycle = readonly (Import & { readonly imports: readonly Import[] })[];

type Checked =
  | { readonly checked: true; readonly cycles: readonly Cycle[] }
  | { readonly checked: false; readonly reason: string };

const moduleOf = (path: string): string => MODULE.exec(path)?.[1] ?? path;

function missingTypescript(): string | undefined {
  const typescript = getAvailableTranspilers().find(({ name }) => name === "typescript");
  if (typescript?.available === true) return undefined;
  return `dependency-cruiser finds no typescript that it can use here, so it checked nothing. It supports ${typescript?.version ?? "none"}.`;
}

function ringOfModules(folders: readonly string[]): readonly string[] {
  const modules = folders.map(moduleOf);
  const ring = modules.filter((name, index) => name !== modules.at(index - 1));
  const first = ring.indexOf(ring.toSorted()[0] ?? "");
  return [...ring.slice(first), ...ring.slice(0, first)];
}

/** Finds the cycles between the Modules that hold `files`, paths from the current folder. */
export async function findCycles(files: readonly string[]): Promise<Checked> {
  const reason = missingTypescript();
  if (reason !== undefined) return { checked: false, reason };
  const roots = [...new Set(files.flatMap((file) => ROOT.exec(file)?.[1] ?? []))];
  if (roots.length === 0) return { checked: false, reason: NO_FILE };

  const { output } = await cruise(roots, {
    validate: true,
    tsPreCompilationDeps: false,
    includeOnly: { path: MODULE_FILES },
    exclude: { path: TEST_FILES },
    ruleSet: {
      forbidden: [
        {
          name: "module-cycle",
          severity: "error",
          scope: "folder",
          from: { path: MODULE_FOLDER },
          to: { circular: true },
        },
      ],
    },
  });
  const { modules, summary } = resultSchema.parse(output);
  if (modules.length === 0) return { checked: false, reason: NO_FILE };

  const imports = modules.flatMap(({ source, dependencies }) =>
    dependencies.map(({ resolved }) => ({ from: source, to: resolved })),
  );
  const rings = summary.violations
    .map(({ cycle }) => ringOfModules(cycle.map(({ name }) => name)))
    .filter((ring) => ring.length > 1);
  const unique = new Map(rings.map((ring) => [ring.join("\n"), ring]));
  const cycles = [...unique.values()].map((ring) =>
    ring.map((from, index) => {
      const to = ring.at(index + 1 - ring.length) ?? from;
      return {
        from,
        to,
        imports: imports.filter((each) => moduleOf(each.from) === from && moduleOf(each.to) === to),
      };
    }),
  );
  return { checked: true, cycles };
}
