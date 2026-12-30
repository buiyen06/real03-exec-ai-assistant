import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const signatures = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /AIza[\w-]{35}/,
  /\b\d{7,12}:[\w-]{32,}/,
  /(?:ghp_|github_pat_|sb_secret_)[\w-]{20,}/,
  /eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/,
  /postgres(?:ql)?:\/\/[^\s:]+:[^\s@]+@/,
];
function inspect(content: string) {
  if (signatures.some(pattern => pattern.test(content))) throw new Error("Possible secret, review privately");
}
function walk(dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if ([".git", ".inspect", ".wrangler", "dist", "node_modules"].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile()) {
      const content = readFileSync(path, "utf8");
      inspect(content);
      if (/\.(?:tsx?|mjs|js|sql)$/.test(path)) {
        const count = content.trimEnd().split("\n").length;
        console.log(path.replaceAll("\\", "/"), count);
        if (count > (/\.tsx?$/.test(path) ? 450 : 500)) throw new Error("Line limit");
      }
    }
  }
}
walk(".");
function git(...args: string[]) {
  return execFileSync("git", ["-c", "safe.directory=" + process.cwd().replaceAll("\\", "/"), ...args], {
    encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
  });
}
const objects = git("rev-list", "--objects", "--all").trim();
if (!objects) {
  console.log("Git history BLOCKED");
  process.exitCode = 2;
} else {
  for (const line of objects.split("\n")) {
    const hash = line.split(" ")[0];
    inspect(git("cat-file", "-p", hash));
  }
  console.log("Git history pattern scan complete");
}
