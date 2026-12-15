import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";
const file = ".env.local";
const db = "travel-agent-pg";
function docker(...args) {
  return execFileSync("docker", args, {
    stdio: ["ignore", "inherit", "inherit"],
  });
}
if (process.argv[2] === "stop") {
  docker("stop", db);
  process.exit(0);
}
const random = () => randomBytes(32).toString("hex");
const prefix = "postgresql://postgres:";
if (!existsSync(file)) {
  writeFileSync(
    file,
    `APP_ORIGIN=http://localhost:3000
DATABASE_URL=${prefix}${random()}@127.0.0.1:54329/postgres
USER_ID_KEY=${random()}
`,
    { flag: "wx", mode: 0o600 },
  );
}
const { DATABASE_URL, USER_ID_KEY } = parseEnv(readFileSync(file, "utf8"));
if (
  !/^postgresql:\/\/postgres:[a-f0-9]{64}@127\.0\.0\.1:54329\/postgres$/.test(
    DATABASE_URL ?? "",
  ) ||
  !USER_ID_KEY
) {
  throw new Error(
    "Existing .env.local is not a generated local configuration. No files or databases changed.",
  );
}
const running = execFileSync(
  "docker",
  ["ps", "-a", "--filter", "name=^/" + db + "$", "--format", "{{.State}}"],
  { encoding: "utf8" },
).trim();
if (!running) {
  const env = {
    ...process.env,
    POSTGRES_PASSWORD: new URL(DATABASE_URL).password,
  };
  execFileSync(
    "docker",
    [
      "run",
      "-d",
      "--name",
      db,
      "-p",
      "127.0.0.1:54329:5432",
      "-e",
      "POSTGRES_PASSWORD",
      "-v",
      "travel-agent-data:/var/lib/postgresql/data",
      "postgres:17",
    ],
    { env, stdio: "inherit" },
  );
} else if (running !== "running") docker("start", db);

for (let i = 0; i < 60; i++) {
  try {
    execFileSync(
      "docker",
      ["exec", db, "pg_isready", "-q", "-h", "127.0.0.1", "-U", "postgres"],
      { stdio: "ignore" },
    );
    break;
  } catch {
    if (i === 59) throw new Error("Postgres did not start");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}
const run = (sql) =>
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      db,
      "psql",
      "-X",
      "-At",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
    ],
    { input: sql, encoding: "utf8" },
  ).trim();
run(
  "create table if not exists public.local_migrations (name text primary key)",
);
for (const path of [
  "tests/roles.sql",
  ...readdirSync("supabase/migrations")
    .filter((n) => /^\d+_\w+\.sql$/.test(n))
    .sort()
    .map((n) => "migrations/" + n),
]) {
  if (run(`select 1 from public.local_migrations where name='${path}'`))
    continue;
  run(
    `begin;\n${readFileSync("supabase/" + path, "utf8")}\ninsert into public.local_migrations values ('${path}');commit;`,
  );
  console.log("Applied", path);
}
console.log("Local database ready. Start the web app at http://localhost:3000");
