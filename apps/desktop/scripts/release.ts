import { spawn } from "node:child_process";
import { constants } from "node:fs";
import {
  access,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { ReleaseError, verifyMinisignSignature } from "./release-helpers";
import {
  runPublish,
  runSetup,
  type CommandOptions,
  type CommandResult,
  type WorkflowDependencies,
} from "./release-workflow";

const REPO_ROOT = resolve(import.meta.dir, "../../..");

function runCommand(
  command: string,
  args: string[],
  options?: CommandOptions,
): Promise<CommandResult> {
  return new Promise((resolveResult) => {
    const child = spawn(command, args, {
      cwd: options?.cwd,
      env: options?.env
        ? { ...process.env, ...options.env }
        : process.env,
      shell: false,
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });
    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      resolveResult({
        exitCode: 127,
        stdout,
        stderr: `${stderr}${error.message}`,
      });
    });
    child.on("close", (code) => {
      resolveResult({ exitCode: code ?? 1, stdout, stderr });
    });
  });
}

function createDependencies(): WorkflowDependencies {
  return {
    root: REPO_ROOT,
    home: homedir(),
    env: process.env,
    now: () => new Date(),
    run: runCommand,
    exists: async (path) => {
      try {
        await access(path, constants.F_OK);
        return true;
      } catch {
        return false;
      }
    },
    readText: (path) => readFile(path, "utf8"),
    readBytes: (path) => readFile(path),
    verifySignature: verifyMinisignSignature,
    writeText: async (path, content) => {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, content, "utf8");
    },
    listDirectory: (path) => readdir(path),
    mkdirp: async (path) => {
      await mkdir(path, { recursive: true });
    },
    remove: async (path) => {
      await rm(path, { force: true });
    },
    log: (message) => {
      console.log(message);
    },
  };
}

async function main(): Promise<void> {
  const [subcommand, ...args] = process.argv.slice(2);
  const deps = createDependencies();
  if (subcommand === "setup") {
    await runSetup(deps);
    return;
  }
  if (subcommand === "publish") {
    await runPublish(args, deps);
    return;
  }
  throw new ReleaseError(
    "Usage: bun run release:setup | bun run release:publish -- <version> [--notes <text>]",
  );
}

try {
  await main();
} catch (error) {
  if (error instanceof ReleaseError) {
    console.error(error.message);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
}
