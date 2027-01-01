import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "discord-"));
const wasm = join(dir, "core.wasm");
const js = join(dir, "core.js");

function run(...cmd) {
  const result = Bun.spawnSync(cmd, {
    cwd: "core",
    env: { ...process.env, BLOOD_TOOLCHAIN: "local", BLOOD_CPU: "-mno-simd128" },
    stderr: "inherit",
  });
  if (!result.success) {
    console.error(result.stdout.toString().slice(-4096));
    throw new Error(`${cmd[0]} exited with ${result.exitCode}`);
  }
  return result.stdout.toString();
}

try {
  const version = run("blood", "--version");
  if (!/^blood 0\.0\.30 /.test(version)) throw new Error("Put Blood 0.0.30 first on PATH.");
  console.log(version.trim());
  console.log(run("blood", "check").trim());
  console.log(run("blood", "lint").trim());
  run(
    "blood", "build", "discord", "--offline", "--emit", "cdylib",
    "--target", "wasm32-unknown-unknown", "--opt", "s", "-o", wasm,
  );
  run("wasm2js", wasm, "--all-features", "-O", "-o", js);

  // Scope Binaryen's linear memory to one invocation.
  const code = await Bun.file(js).text();
  const end = code.indexOf("export var memory = retasmFunc.memory;");
  if (end < 0 || /^import /m.test(code)) throw new Error("Unexpected wasm2js module format.");
  const module = `export function create() {
    ${code.slice(0, end)}
    retasmFunc.__wasm_call_ctors();
    return retasmFunc;
  }`;
  const output = new Bun.Transpiler({
    loader: "js", minifyWhitespace: true, minifyIdentifiers: true,
  }).transformSync(module);
  if (Buffer.byteLength(output) > 2_000_000 || /\b(WebAssembly|eval|Function|import)\b/.test(output))
    throw new Error("Generated module exceeds Executor's limits or needs runtime code loading.");
  console.log("Generated", await Bun.write("executor-app/core.generated.js", output), "bytes");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
