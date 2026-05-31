import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const output = join(root, "www");
const entries = ["index.html", "src"];

function ensureDirectory(path) {
  if (!existsSync(path)) {
    mkdirSync(path, { recursive: true });
  }
}

function copyPath(source, target) {
  const stats = statSync(source);
  if (stats.isDirectory()) {
    ensureDirectory(target);
    for (const entry of readdirSync(source)) {
      copyPath(join(source, entry), join(target, entry));
    }
    return;
  }

  ensureDirectory(dirname(target));
  copyFileSync(source, target);
}

ensureDirectory(output);
for (const entry of entries) {
  copyPath(join(root, entry), join(output, entry));
}

console.log(`Built web assets into ${output}`);
