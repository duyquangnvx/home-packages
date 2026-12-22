import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { connect, createServer } from "node:net";

const port = Number(process.env["MACHINE_LOCK_PORT"]);

async function hold(): Promise<void> {
  const server = createServer();
  server.listen({ host: "127.0.0.1", port, exclusive: true });
  try {
    await once(server, "listening");
  } catch {
    process.stderr.write("machine-lock: waiting for its holder\n");
    const socket = connect({ host: "127.0.0.1", port }).resume();
    await once(socket, "close");
    await hold();
  }
}

if (process.env["MACHINE_LOCK_HELD"] === undefined) await hold();
const [program = "", ...args] = process.argv.slice(2);
const run = spawnSync(program, args, {
  stdio: "inherit",
  env: { ...process.env, MACHINE_LOCK_HELD: "1" },
});
process.exit(run.status ?? 1);
