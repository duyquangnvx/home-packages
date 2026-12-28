#!/usr/bin/env node
import { checkTypes } from "../modules/type-check/index.ts";

process.exitCode = checkTypes(process.argv.slice(2));
