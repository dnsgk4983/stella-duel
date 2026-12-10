import { copyFile, cp, mkdir, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileAsync } from "sass";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "src");
const dist = join(root, "dist");

await mkdir(join(dist, "styles"), { recursive: true });
await mkdir(join(dist, "src"), { recursive: true });
for (const folder of ["views", "game"]) {
    await cp(join(source, folder), join(dist, "src", folder), { recursive: true });
}
await cp(join(root, "public", "art"), join(dist, "art"), { recursive: true });
for (const entry of await readdir(join(source, "pages"))) {
    if (entry.endsWith(".html")) await copyFile(join(source, "pages", entry), join(dist, entry));
}
for (const entry of await readdir(join(source, "styles"))) {
    if (entry.startsWith("_") || !entry.endsWith(".scss")) continue;
    const file = join(dist, "styles", basename(entry, ".scss") + ".css");
    await mkdir(dirname(file), { recursive: true });
    const result = await compileAsync(join(source, "styles", entry), { style: "compressed" });
    await writeFile(file, result.css);
}
console.log("스텔라 듀얼 빌드 완료: dist/");
