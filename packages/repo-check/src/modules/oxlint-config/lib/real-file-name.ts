import { extname } from "node:path";

import type { ESTree, Rule } from "@oxlint/plugins";

import { namesAFile, sourceEmittedAs } from "./emitted-name.ts";

function textOf(source: ESTree.Expression | null): string | undefined {
  if (source?.type === "Literal" && typeof source.value === "string") return source.value;
  if (source?.type === "TemplateLiteral" && source.expressions.length === 0) {
    return source.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

export const realFileName: Rule = {
  meta: {
    type: "problem",
    messages: {
      emitted:
        "No file has the name {{specifier}}: import {{real}}. Node runs the source as it is and fails on the name TypeScript would emit.",
    },
  },
  create(context) {
    const check = (source: ESTree.Expression | null): void => {
      const specifier = textOf(source);
      if (source === null || specifier === undefined) return;
      const path = sourceEmittedAs(specifier, context.filename);
      if (path === undefined || namesAFile(specifier, context.filename)) return;
      const real = `${specifier.slice(0, -extname(specifier).length)}${extname(path)}`;
      context.report({ node: source, messageId: "emitted", data: { specifier, real } });
    };
    return {
      ImportDeclaration: ({ source }) => check(source),
      ExportNamedDeclaration: ({ source }) => check(source),
      ExportAllDeclaration: ({ source }) => check(source),
      ImportExpression: ({ source }) => check(source),
    };
  },
};
