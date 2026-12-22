#!/usr/bin/env node
import { readFileSync } from "node:fs";

import { checkBeforeStop } from "../modules/stop-hook/index.ts";

const STDIN = 0;

process.exitCode = checkBeforeStop(readFileSync(STDIN, "utf8"));
