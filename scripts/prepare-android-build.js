import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const mirrorLines = [
  "        maven { url 'https://maven.aliyun.com/repository/google' }",
  "        maven { url 'https://maven.aliyun.com/repository/central' }",
  "        maven { url 'https://maven.aliyun.com/repository/public' }"
].join("\n");

const targets = [
  join(root, "android", "build.gradle"),
  join(root, "android", "capacitor-cordova-android-plugins", "build.gradle"),
  join(root, "node_modules", "@capacitor", "android", "capacitor", "build.gradle")
];

function patchFile(path) {
  if (!existsSync(path)) return;
  let text = readFileSync(path, "utf8");

  text = text.replace(/repositories \{\n(?!\s*maven \{ url 'https:\/\/maven\.aliyun\.com\/repository\/google' \})/g, `repositories {\n${mirrorLines}\n`);
  text = text.replace(/sourceCompatibility JavaVersion\.VERSION_21/g, "sourceCompatibility JavaVersion.VERSION_17");
  text = text.replace(/targetCompatibility JavaVersion\.VERSION_21/g, "targetCompatibility JavaVersion.VERSION_17");

  text = text.replace(/(compileSdk[^\n]*\n)(?!\s*buildToolsVersion "35\.0\.0")/g, '$1    buildToolsVersion "35.0.0"\n');
  writeFileSync(path, text);
}

for (const target of targets) {
  patchFile(target);
}

const capacitorBuild = join(root, "android", "app", "capacitor.build.gradle");
if (existsSync(capacitorBuild)) {
  patchFile(capacitorBuild);
}

console.log("Prepared Android Gradle files for local debug builds.");
