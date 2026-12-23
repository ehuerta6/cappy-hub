import { spawn, spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const UNUSED_SERVICES =
  "realtime,storage-api,imgproxy,mailpit,studio,edge-runtime,logflare,vector,supavisor";

const forceReset = process.argv.includes("--reset");
const includeStudio = process.argv.includes("--studio");

function runSync(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: "utf8",
    stdio: options.capture ? "pipe" : "inherit",
  });
  if (result.error) throw result.error;
  return result;
}

function parseEnv(output) {
  const values = {};
  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(?:"(.*)"|(.*))$/);
    if (!match) continue;
    values[match[1]] = match[2] ?? match[3] ?? "";
  }
  return values;
}

function getSupabaseEnv() {
  const status = runSync("npx", ["supabase", "status", "-o", "env"], {
    capture: true,
  });
  if (status.status !== 0) return null;
  const env = parseEnv(status.stdout ?? "");
  const apiUrl = env.API_URL ?? env.SUPABASE_URL;
  const publishableKey =
    env.PUBLISHABLE_KEY ?? env.ANON_KEY ?? env.SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey =
    env.SERVICE_ROLE_KEY ?? env.SECRET_KEY ?? env.SUPABASE_SECRET_KEY;
  if (!apiUrl || !publishableKey || !serviceRoleKey) return null;
  return { apiUrl, publishableKey, serviceRoleKey };
}

async function isLocalSeedReady(env) {
  const admin = createClient(env.apiUrl, env.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin
    .from("officers")
    .select("id,auth_user_id")
    .eq("id", -1001)
    .maybeSingle();
  if (error)
    throw new Error("Could not verify the local Admin. Retry local:dev.");
  if (data?.auth_user_id) return true;

  const { count, error: countError } = await admin
    .from("officers")
    .select("id", { count: "exact", head: true });
  if (countError || count === null) {
    throw new Error("Could not verify local Officers. Retry local:dev.");
  }
  if (count !== 0) {
    throw new Error(
      "The local Admin is missing or unlinked. Use npm run local:dev -- --reset only if you want to discard local data.",
    );
  }
  return false;
}

let env = getSupabaseEnv();

if (!env) {
  console.log(
    "\nStarting local Supabase (Postgres, Auth, PostgREST, Kong only)...",
  );
  const startArgs = includeStudio
    ? ["supabase", "start"]
    : ["supabase", "start", "-x", UNUSED_SERVICES];
  const started = runSync("npx", startArgs);
  if (started.status !== 0) process.exit(started.status ?? 1);
  env = getSupabaseEnv();
  if (!env) {
    throw new Error(
      "Local Supabase started, but credentials could not be read.",
    );
  }
} else {
  console.log("\nLocal Supabase is already running.");
}

const needsSetup = forceReset || !(await isLocalSeedReady(env));
if (needsSetup) {
  const setupArgs = ["scripts/setup-local-dev.mjs"];
  if (!forceReset) setupArgs.push("--skip-reset");
  const setup = runSync("node", setupArgs);
  if (setup.status !== 0) process.exit(setup.status ?? 1);
} else {
  console.log("Local synthetic seed and test accounts are already ready.");
}

console.log("\nStarting Next.js dev server...\n");
const dev = spawn("npm", ["run", "dev"], {
  cwd: process.cwd(),
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    dev.kill(signal);
  });
}

dev.on("exit", (code) => {
  process.exit(code ?? 0);
});
