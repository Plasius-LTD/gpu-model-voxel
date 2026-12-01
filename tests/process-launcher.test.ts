import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { win32 } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const launcher = require("cross-spawn");
const escape = require("cross-spawn/lib/util/escape");

// Exercise the installed parser without running cmd.exe or a crafted command.
// Native Windows execution remains a separate, unavailable environment check.
function windowsParser(resolve = (parsed: { command: string }): string | null => win32.join("C:\\tools", parsed.command)) {
  const module = { exports: {} as (command: string, args: string[]) => { command: string; args: string[]; options: object } };
  runInNewContext(readFileSync(require.resolve("cross-spawn/lib/parse"), "utf8"), {
    module, process: { platform: "win32", env: { comspec: "cmd.exe" } },
    require(name: string) {
      if (name === "path") return win32;
      if (name === "./util/escape") return escape;
      if (name === "./util/readShebang") return () => null;
      if (name === "./util/resolveCommand") return resolve;
      throw new Error("unexpected-parser-dependency");
    },
  });
  return module.exports;
}

describe("patched compatible build process launcher", () => {
  it("admits only patched 7.x lock/install copies within ESLint's existing range", () => {
    const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
    const copies = Object.entries(lock.packages).filter(([path]) => path.endsWith("node_modules/cross-spawn"));
    expect(copies.length).toBeGreaterThan(0);
    for (const [path, raw] of copies) {
      const entry = raw as { version: string; dev: boolean; resolved: string; integrity: string };
      expect(entry.version).toMatch(/^7\.[1-9][0-9]*\.[0-9]+$/);
      expect(entry.dev).toBe(true);
      expect(entry.resolved).toBe(`https://registry.npmjs.org/cross-spawn/-/cross-spawn-${entry.version}.tgz`);
      expect(entry.integrity).toMatch(/^sha512-/);
      expect(JSON.parse(readFileSync(`${path}/package.json`, "utf8")).version).toBe(entry.version);
    }
  });

  it("keeps embedded quotes and environment references inside batch arguments", () => {
    expect(escape.batchArgument('" & echo marker & "')).toBe('""" & echo marker & """');
    expect(escape.batchArgument("%fixture%")).toBe('"%%cd:~,%fixture%%cd:~,%"');
    expect(escape.batchArgument("!fixture!")).toBe('"!fixture!"');
    expect(escape.batchArgument("project files")).toBe('"project files"');
    expect(escape.batchArgument("")).toBe('""');
  });

  it("detects ordinary, quoted and trailing-dot/space batch paths with delayed expansion disabled", () => {
    const parse = windowsParser();
    for (const command of ["runner.cmd", "runner.bat", "runner.cmd. ", '"runner.cmd"']) {
      const result = parse(command, ['" & echo marker & "', "%fixture%", "!fixture!"]);
      expect(result.command).toBe("cmd.exe");
      expect(result.args.slice(0, 5)).toEqual(["/d", "/e:on", "/v:off", "/s", "/c"]);
      expect(result.args[5]).toContain('""" & echo marker & """');
      expect(result.args[5]).toContain('"%%cd:~,%fixture%%cd:~,%"');
      expect(result.args[5]).toContain('"C:\\tools\\runner.');
      expect(result.options).toMatchObject({ windowsVerbatimArguments: true });
    }
    const executable = parse("runner.exe", ["project files"]);
    expect(executable.command).toBe("runner.exe"); expect(executable.args).toEqual(["project files"]);
    const unresolved = windowsParser(parsed => parsed.command === "runner" ? "C:\\tools\\runner.cmd" : null)("runner. ", ['" & echo marker & "']);
    expect(unresolved.args.slice(0, 5)).toEqual(["/d", "/e:on", "/v:off", "/s", "/c"]);
    expect(unresolved.args[5]).toContain('""" & echo marker & """');
  });

  it("rejects line breaks at the installed command and argument boundary", () => {
    for (const value of ["first\nsecond", "first\rsecond", "first\r\nsecond"]) {
      for (const name of ["command", "argument", "batchCommand", "batchArgument"]) {
        expect(() => escape[name](value)).toThrow("cannot contain line breaks");
      }
      expect(() => windowsParser()("runner.cmd", [value])).toThrow("cannot contain line breaks");
    }
  });

  it("preserves literal ordinary arguments through the real public child-process API", () => {
    const args = ["project files", "quote\"value", "percent%value", "ampersand&value", ""];
    const child = launcher.sync(process.execPath, ["-e", "process.stdout.write(JSON.stringify(process.argv.slice(1)))", ...args],
      { encoding: "utf8", shell: false, timeout: 5000 });
    expect(child.error ?? undefined).toBeUndefined(); expect(child.status).toBe(0); expect(child.stderr).toBe("");
    expect(JSON.parse(child.stdout)).toEqual(args);
  });
});
