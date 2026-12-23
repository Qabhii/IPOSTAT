/**
 * The real entry point as a child process: configuration refusal, loopback
 * binding, and SIGTERM handling. The database is unreachable (closed loopback
 * port); the process never needs it to start or stop.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MAIN = path.resolve(import.meta.dirname, "../../src/main.ts");

interface Run {
  code: number | null;
  stdout: string;
  stderr: string;
}

function start(env: Record<string, string>) {
  const child = spawn(process.execPath, ["--no-warnings", MAIN], {
    env: { PATH: process.env.PATH ?? "", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (c: Buffer) => (stdout += c.toString()));
  child.stderr.on("data", (c: Buffer) => (stderr += c.toString()));
  const finished = new Promise<Run>((resolve) =>
    child.on("exit", (code) => resolve({ code, stdout, stderr })),
  );
  return { child, finished, output: () => stdout };
}

async function waitFor(predicate: () => boolean, timeoutMs = 10_000) {
  const end = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > end) throw new Error("timed out waiting for condition");
    await new Promise((r) => setTimeout(r, 50));
  }
}

const token = randomBytes(32).toString("base64url");
const password = "synthetic-pw-" + randomBytes(6).toString("hex");

describe("main process", () => {
  it("refuses invalid configuration with exit 78 and no secret values", async () => {
    const run = await start({
      DATABASE_URL: `postgres://u:${password}@db.example.com/ipostat`,
      SVC_WEB_TOKEN: "short-" + password,
      API_HOST: "0.0.0.0",
    }).finished;
    expect(run.code).toBe(78);
    expect(run.stderr).toContain("DATABASE_URL must point to a loopback host");
    expect(run.stderr).toContain("API_HOST must be a loopback address");
    expect(run.stderr + run.stdout).not.toContain(password);
  });

  it("binds to loopback, serves, and exits 0 on SIGTERM", async () => {
    const port = String(41_000 + Math.floor(Math.random() * 2_000));
    const proc = start({
      DATABASE_URL: `postgres://u:${password}@127.0.0.1:1/ipostat`,
      API_DATABASE_URL: `postgres://r:${password}@127.0.0.1:1/ipostat`,
      SVC_WEB_TOKEN: token,
      API_PORT: port,
    });
    await waitFor(() => proc.output().includes('"msg":"listening"'));
    const res = await fetch(`http://127.0.0.1:${port}/v1/health/live`);
    expect(res.status).toBe(200);

    proc.child.kill("SIGTERM");
    const run = await proc.finished;
    expect(run.code).toBe(0);
    expect(run.stdout).toContain('"host":"127.0.0.1"');
    expect(run.stdout).toContain("shutdown complete");
    expect(run.stdout + run.stderr).not.toContain(password);
    expect(run.stdout + run.stderr).not.toContain(token);
  });
});
