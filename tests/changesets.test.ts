import { join } from "node:path";

import { readChangesets } from "@changesets/read";
import { expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const TELLS_WHO_UPGRADES = /\bto upgrade\b|\bnothing changes\b|\bfirst release\b/iu;

it("says in each Changeset above a patch how to upgrade, or for whom nothing changes", async () => {
  const silent = (await readChangesets(ROOT))
    .filter(({ releases }) => releases.some(({ type }) => type === "major" || type === "minor"))
    .filter(({ summary }) => !TELLS_WHO_UPGRADES.test(summary))
    .map(({ id }) => `.changeset/${id}.md`);

  expect(silent, 'write "To upgrade, …" or "Nothing changes …": agents upgrade from it').toEqual(
    [],
  );
});
