import { posix } from "node:path";

import { cruise, getAvailableTranspilers } from "dependency-cruiser";
import { z } from "zod";

const MODULE_FILE = /^(?<module>(?:.*?\/)?src\/modules\/[^/]+)\/(?<inside>.+)$/u;
const TEST_FILE = /^tests\/|[.]test[.]tsx?$/u;

const NO_FILE =
  "expected TypeScript files in a folder src/modules/<name>/ under the current one, found none, so it checked nothing. Run it from the root of the repo.";

const resultSchema = z.object({
  modules: z.array(
    z.object({
      source: z.string(),
      dependencies: z.array(z.object({ resolved: z.string() })),
    }),
  ),
});

type Import = { readonly from: string; readonly to: string };
type Step = Import & { readonly imports: readonly Import[] };
type Cycle = readonly Step[];
export type Tangle = {
  readonly modules: readonly string[];
  readonly shortest: Cycle;
  readonly others: number;
};

type Checked =
  | { readonly checked: true; readonly tangles: readonly Tangle[] }
  | { readonly checked: false; readonly reason: string };

function moduleOf(file: string): string | undefined {
  const { module, inside } = MODULE_FILE.exec(file)?.groups ?? {};
  return inside === undefined || TEST_FILE.test(inside) ? undefined : module;
}

function missingTypescript(): string | undefined {
  const typescript = getAvailableTranspilers().find(({ name }) => name === "typescript");
  if (typescript?.available === true) return undefined;
  return `dependency-cruiser finds no typescript that it can use here, so it checked nothing. It supports ${typescript?.version ?? "none"}.`;
}

async function importsUnder(folders: readonly string[]): Promise<readonly Import[]> {
  const { output } = await cruise([...folders], {
    tsPreCompilationDeps: false,
    includeOnly: "src/modules/",
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "node", "default"],
    },
  });
  const result = resultSchema.safeParse(output);
  if (!result.success) {
    throw new Error(
      `expected dependency-cruiser to list files with what they import: ${z.prettifyError(result.error)}`,
    );
  }
  return result.data.modules.flatMap(({ source, dependencies }) =>
    dependencies.map(({ resolved }) => ({ from: source, to: resolved })),
  );
}

function stepsBetweenModules(
  imports: readonly Import[],
  modules: ReadonlyMap<string, string>,
): readonly Step[] {
  const between = imports.flatMap((each) => {
    const from = modules.get(each.from);
    const to = modules.get(each.to);
    return from === undefined || to === undefined || from === to ? [] : [{ from, to, each }];
  });
  const groups = Map.groupBy(between, ({ from, to }) => `${from}\n${to}`);
  return [...groups.values()].flatMap(([first, ...rest]) =>
    first === undefined
      ? []
      : [{ from: first.from, to: first.to, imports: [first, ...rest].map(({ each }) => each) }],
  );
}

function shortestCycleFrom(first: Step, steps: readonly Step[]): Cycle | undefined {
  const reached = new Set([first.to]);
  const ways = [{ last: first, way: [first] }];
  for (const { last, way } of ways) {
    if (last.to === first.from) return way;
    for (const step of steps) {
      if (step.from === last.to && !reached.has(step.to)) {
        reached.add(step.to);
        ways.push({ last: step, way: [...way, step] });
      }
    }
  }
  return undefined;
}

function fromFirstName(cycle: Cycle): Cycle {
  const names = cycle.map(({ from }) => from);
  const first = names.indexOf(names.toSorted()[0] ?? "");
  return [...cycle.slice(first), ...cycle.slice(0, first)];
}

const modulesOf = (cycles: readonly Cycle[]): readonly string[] =>
  [...new Set(cycles.flat().map(({ from }) => from))].toSorted();

function groupedBySharedModule(cycles: readonly Cycle[]): readonly (readonly Cycle[])[] {
  return cycles.reduce<readonly (readonly Cycle[])[]>((groups, cycle) => {
    const names = modulesOf([cycle]);
    const shares = (group: readonly Cycle[]): boolean =>
      modulesOf(group).some((name) => names.includes(name));
    return [...groups.filter((group) => !shares(group)), [...groups.filter(shares).flat(), cycle]];
  }, []);
}

function tangleOf(cycles: readonly Cycle[]): readonly Tangle[] {
  const [shortest, ...others] = cycles.toSorted((one, other) => one.length - other.length);
  return shortest === undefined
    ? []
    : [{ modules: modulesOf(cycles), shortest, others: others.length }];
}

export async function findTangles(files: readonly string[]): Promise<Checked> {
  const reason = missingTypescript();
  if (reason !== undefined) return { checked: false, reason };
  const modules = new Map(
    files.flatMap((file) => {
      const module = moduleOf(file);
      return module === undefined ? [] : [[file, module] as const];
    }),
  );
  if (modules.size === 0) return { checked: false, reason: NO_FILE };

  const folders = new Set([...modules.values()].map((module) => posix.dirname(module)));
  const steps = stepsBetweenModules(await importsUnder([...folders]), modules);
  const cycles = steps
    .flatMap((step) => {
      const cycle = shortestCycleFrom(step, steps);
      return cycle === undefined ? [] : [fromFirstName(cycle)];
    })
    .map((cycle) => [cycle.map(({ from }) => from).join("\n"), cycle] as const);
  const unique = [...new Map(cycles).values()];
  return { checked: true, tangles: groupedBySharedModule(unique).flatMap(tangleOf) };
}
