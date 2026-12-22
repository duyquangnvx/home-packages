import { once } from "node:events";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { homedir } from "node:os";
import { join } from "node:path";

import { onTestFinished } from "vitest";

import { tempDir } from "./temp-repo.ts";

const LOCK = join(".agents", "home", "scripts", "machine-lock.ts");
const INSTALLED = join(homedir(), LOCK);

export const STAND_IN = join(import.meta.dirname, "stand-in-lock.ts");

export const locks = [
  { name: "a stand-in for the lock", file: STAND_IN },
  ...(existsSync(INSTALLED) ? [{ name: "the installed lock", file: INSTALLED }] : []),
];

export type Holder = { readonly port: string; readonly release: () => void };

export async function holdPort(): Promise<Holder> {
  const waiting = new Set<Socket>();
  const server = createServer((socket) => {
    waiting.add(socket);
    socket.on("error", () => socket.destroy());
    socket.write("machine-lock another check\n");
  });
  server.listen({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error(`Expected the holder to listen on a port, got ${address}`);
  }
  const release = (): void => {
    server.close();
    for (const socket of waiting) socket.destroy();
  };
  onTestFinished(release);
  return { port: String(address.port), release };
}

export async function freePort(): Promise<string> {
  const { port, release } = await holdPort();
  release();
  return port;
}

export function homeWithLock(file: string): string {
  const home = tempDir();
  mkdirSync(join(home, ".agents", "home", "scripts"), { recursive: true });
  copyFileSync(file, join(home, LOCK));
  return home;
}
