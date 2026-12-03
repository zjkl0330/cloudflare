/**
 * 把 native/ 里的壳定制写回 `cap add` 生成的 android 工程。
 *
 * 为什么需要：android/ 在 .gitignore 里，CI 每次 `npx cap add android` 重新生成，
 * 手工改的 MainActivity / 插件 / 清单 / file_paths 全部会被抹掉。
 * 这个脚本在 cap sync 之后、gradle 之前跑，包名从生成的 MainActivity 读（APP_ID secret 换包名也适配）。
 *
 * 用法：在 app/console 下 `node native/apply.mjs`
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const android = path.join(root, "android");
const main = path.join(android, "app/src/main");
const javaRoot = path.join(main, "java");

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}

if (!fs.existsSync(javaRoot)) {
  console.error("没有 android/app/src/main/java —— 先跑 npx cap add android");
  process.exit(1);
}

const mainActivity = walk(javaRoot).find((f) => f.endsWith("MainActivity.java"));
if (!mainActivity) {
  console.error("找不到生成的 MainActivity.java");
  process.exit(1);
}
const pkgMatch = /^\s*package\s+([\w.]+);/m.exec(fs.readFileSync(mainActivity, "utf8"));
if (!pkgMatch) {
  console.error("MainActivity.java 里读不出 package");
  process.exit(1);
}
const pkg = pkgMatch[1];
const tpl = (name) =>
  fs.readFileSync(path.join(root, "native", name), "utf8").replace("__APP_PACKAGE__", pkg);

fs.writeFileSync(path.join(path.dirname(mainActivity), "ApkUpdaterPlugin.java"), tpl("ApkUpdaterPlugin.java"));
fs.writeFileSync(mainActivity, tpl("MainActivity.java"));
console.log(`已写入原生插件（package ${pkg}）`);

// ---- AndroidManifest：装 APK 的权限 + FileProvider ----
const manifestPath = path.join(main, "AndroidManifest.xml");
let manifest = fs.readFileSync(manifestPath, "utf8");
if (!manifest.includes("REQUEST_INSTALL_PACKAGES")) {
  manifest = manifest.replace(
    "</manifest>",
    '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>',
  );
}
if (!manifest.includes("androidx.core.content.FileProvider")) {
  const provider = `        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
`;
  manifest = manifest.replace("</application>", provider + "    </application>");
}
fs.writeFileSync(manifestPath, manifest);

// ---- file_paths：下载目录（externalFilesDir/Download 与 filesDir/apk 都覆盖）----
const xmlDir = path.join(main, "res/xml");
fs.mkdirSync(xmlDir, { recursive: true });
fs.writeFileSync(
  path.join(xmlDir, "file_paths.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-path name="my_images" path="." />
    <cache-path name="my_cache_images" path="." />
    <external-files-path name="apk_download" path="Download/" />
    <files-path name="apk_files" path="apk/" />
</paths>
`,
);
console.log("已注入 REQUEST_INSTALL_PACKAGES / FileProvider / file_paths.xml");
