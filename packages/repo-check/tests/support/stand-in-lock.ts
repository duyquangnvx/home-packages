import { spawn } from "node:child_process";
import { once } from "node:events";
import { connect, createServer } from "node:net";

const given = process.argv.slice(2);
const light = given[0] === "--light";
const port = Number(process.env[light ? "MACHINE_LOCK_LIGHT_PORT" : "MACHINE_LOCK_PORT"]);

async function hold(): Promise<void> {
  const server = createServer();
  server.listen({ host: "127.0.0.1", port, exclusive: true });
  try {
    await once(server, "listening");
  } catch {
    process.stderr.write("machine-lock: waiting for its holder\n");
    const socket = connect({ host: "127.0.0.1", port }).resume();
    socket.on("error", () => socket.destroy());
    await new Promise((resolve) => {
      socket.once("close", resolve);
    });
    await hold();
  }
}

if (process.env["MACHINE_LOCK_HELD"] === undefined) await hold();
const [program = "", ...args] = light ? given.slice(1) : given;
const replaceShell = process.platform === "win32" ? [] : ["exec"];
const command = [...replaceShell, program, ...args.map((arg) => `"${arg}"`)].join(" ");
const child = spawn(command, {
  stdio: "inherit",
  shell: true,
  env: { ...process.env, MACHINE_LOCK_HELD: "1" },
});
process.on("SIGTERM", () => child.kill("SIGTERM"));
child.once("exit", (code) => process.exit(code ?? 1));
