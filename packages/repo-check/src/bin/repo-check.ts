#!/usr/bin/env node
import { runCheck } from "../modules/check-runner/index.ts";

process.exitCode = await runCheck(process.argv.slice(2), import.meta.filename);
