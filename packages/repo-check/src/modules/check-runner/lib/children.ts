import { spawn, type StdioOptions } from "node:child_process";

const FORWARDED_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

type ForwardedSignal = (typeof FORWARDED_SIGNALS)[number];

type Child = {
  readonly command: string;
  readonly args?: readonly string[];
  readonly shell?: boolean;
  readonly stdout: "inherit" | "pipe";
};

type Ended = { readonly ok: boolean; readonly stdout: string };

export type Children = {
  readonly run: (child: Child) => Promise<Ended>;
  readonly stoppedBy: () => ForwardedSignal | undefined;
};

/** Passes the signals this process gets on to the child that `run` started, while `work` lasts. */
export async function withChildren<T>(work: (children: Children) => Promise<T>): Promise<T> {
  let stoppedBy: ForwardedSignal | undefined;
  let kill: ((signal: ForwardedSignal) => void) | undefined;
  const forward = (signal: ForwardedSignal): void => {
    stoppedBy ??= signal;
    kill?.(signal);
  };
  const run = ({ command, args = [], shell = false, stdout }: Child): Promise<Ended> =>
    new Promise((resolve) => {
      const stdio: StdioOptions = ["inherit", stdout, stdout === "pipe" ? "ignore" : "inherit"];
      const child = shell ? spawn(command, { stdio, shell }) : spawn(command, args, { stdio });
      const chunks: Buffer[] = [];
      kill = (signal) => child.kill(signal);
      child.stdout?.on("data", (chunk: Buffer) => chunks.push(chunk));
      child.once("error", (error) => {
        process.stderr.write(`repo-check: could not run ${command}: ${error.message}\n`);
        resolve({ ok: false, stdout: "" });
      });
      child.once("close", (code) => {
        kill = undefined;
        resolve({ ok: code === 0, stdout: Buffer.concat(chunks).toString("utf8") });
      });
    });

  for (const signal of FORWARDED_SIGNALS) process.on(signal, forward);
  try {
    return await work({ run, stoppedBy: () => stoppedBy });
  } finally {
    for (const signal of FORWARDED_SIGNALS) process.off(signal, forward);
  }
}
