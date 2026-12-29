import { typescriptFiles } from "../repo-files/index.ts";
import { type Tangle, findTangles } from "./lib/cycles.ts";

const USAGE = "usage: repo-check-modules";
const CANARIES = "**/lint/canary/**";
const LISTED_PER_STEP = 3;
const CYCLE_EXIT = 1;
const UNCHECKED_EXIT = 2;
const ADVICE =
  "Move what both sides of a cycle need into a Module below them, or take it as a parameter. An import of types alone is fine.";

function described({ modules, shortest, others }: Tangle): string {
  const steps = shortest.flatMap(({ from, to, imports }) => {
    const more = imports.length - LISTED_PER_STEP;
    return [
      ...imports.slice(0, LISTED_PER_STEP).map((each) => `  ${each.from} imports ${each.to}`),
      ...(more > 0 ? [`  and ${more} more from ${from} to ${to}`] : []),
    ];
  });
  const names = shortest.map(({ from }) => from);
  const rest = others > 0 ? [`  and at least ${others} more between ${modules.join(", ")}`] : [];
  return [[...names, names[0]].join(" -> "), ...steps, ...rest, ""].join("\n");
}

function unchecked(reason: string): number {
  process.stderr.write(`repo-check-modules: ${reason}\n`);
  return UNCHECKED_EXIT;
}

/** Reports the cycles between the Modules under the current folder, with the files that make the shortest ones. */
export async function checkModules(args: readonly string[]): Promise<number> {
  if (args.length > 0) return unchecked(`takes no argument, got ${args.join(" ")}\n${USAGE}`);
  const result = await findTangles(typescriptFiles(process.cwd(), [CANARIES]));
  if (!result.checked) return unchecked(result.reason);
  if (result.tangles.length === 0) return 0;
  process.stdout.write(`${[...result.tangles.map(described), ADVICE].join("\n")}\n`);
  return CYCLE_EXIT;
}
