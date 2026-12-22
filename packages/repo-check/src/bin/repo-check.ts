#!/usr/bin/env node
import { runCheck } from "../modules/check-runner/index.ts";

process.exitCode = runCheck(process.argv.slice(2), import.meta.filename);
