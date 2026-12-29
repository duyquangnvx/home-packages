#!/usr/bin/env node
import { checkModules } from "../modules/module-cycles/index.ts";

process.exitCode = await checkModules(process.argv.slice(2));
