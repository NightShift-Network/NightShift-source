import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(sourceRoot, ".env");

// CI (GitHub Actions) passes the token as an environment variable from a
// repository secret; local runs read it from the git-ignored .env file.
function readTokenFromEnvFile() {
  if (!existsSync(envPath)) return "";
  const envText = readFileSync(envPath, "utf8");
  const tokenLine = envText.split(/\r?\n/).find(line => /^\s*PROXY_REPO_TOKEN\s*=/.test(line));
  return tokenLine?.slice(tokenLine.indexOf("=") + 1).trim().replace(/^(['"])(.*)\1$/, "$2") || "";
}

const buildStatic = directory => ["scripts/build-static.mjs", directory, "--plugins", pluginsPath];
const TARGETS = {
  proxy: { repository: "NightShift-proxy", build: directory => ["scripts/publish-proxy.mjs", directory] },
  static: { repository: "NightShift-static", build: buildStatic },
  // The same build, served by GitHub Pages at https://nightshift-network.github.io.
  site: { repository: "nightshift-network.github.io", build: buildStatic },
};
const target = TARGETS[process.argv[2] || "proxy"];
if (!target) throw new Error(`Unknown target ${process.argv[2]}. Use one of: ${Object.keys(TARGETS).join(", ")}.`);

const token = process.env.PROXY_REPO_TOKEN?.trim() || readTokenFromEnvFile();

if (!token) {
  throw new Error(`Set PROXY_REPO_TOKEN in the environment (GitHub Actions secret) or in ${envPath}. The .env file is ignored by Git.`);
}

const temporaryDir = mkdtempSync(path.join(os.tmpdir(), "nightshift-proxy-publish-"));
const askpassPath = path.join(temporaryDir, "git-askpass.sh");
const repositoryPath = path.join(temporaryDir, "repository");
const pluginsPath = path.join(temporaryDir, "official-plugins");
const gitEnv = {
  ...process.env,
  GIT_ASKPASS: askpassPath,
  GIT_TERMINAL_PROMPT: "0",
  NIGHTSHIFT_PROXY_TOKEN: token,
};

writeFileSync(askpassPath, "#!/bin/sh\ncase \"$1\" in\n  *Username*) printf '%s\\n' 'x-access-token' ;;\n  *) printf '%s\\n' \"$NIGHTSHIFT_PROXY_TOKEN\" ;;\nesac\n");
chmodSync(askpassPath, 0o700);

function run(command, args, cwd, env = process.env) {
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status}`);
}

try {
  run("git", ["clone", `https://github.com/NightShift-Network/${target.repository}.git`, repositoryPath], sourceRoot, gitEnv);
  if (target.build === buildStatic) {
    run("git", ["clone", "--depth", "1", "https://github.com/NightShift-Network/official-plugins.git", pluginsPath], sourceRoot);
  }
  run(process.execPath, target.build(repositoryPath), sourceRoot);
  run("git", ["checkout", "-B", "main"], repositoryPath);
  run("git", ["config", "user.name", "NightShift Publisher"], repositoryPath);
  run("git", ["config", "user.email", "nightshift-publisher@users.noreply.github.com"], repositoryPath);
  run("git", ["add", "-A"], repositoryPath);

  const stagedChanges = spawnSync("git", ["diff", "--cached", "--quiet"], { cwd: repositoryPath, stdio: "ignore" });
  if (stagedChanges.status === 0) {
    console.log(`${target.repository} already matches this source commit.`);
  } else if (stagedChanges.status === 1) {
    const sourceCommit = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: sourceRoot, encoding: "utf8" });
    if (sourceCommit.status !== 0) throw new Error("Could not read the source commit.");
    run("git", ["commit", "-m", `Publish source ${sourceCommit.stdout.trim()}`], repositoryPath);
    run("git", ["push", "--set-upstream", "origin", "main"], repositoryPath, gitEnv);
  } else {
    throw new Error(`Could not inspect staged ${target.repository} changes.`);
  }
} finally {
  rmSync(temporaryDir, { recursive: true, force: true });
}
