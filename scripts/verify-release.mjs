import { readdirSync, readFileSync, existsSync } from "node:fs";
const pages = readdirSync("dist").filter(path => path.endsWith(".html"));
if (!pages.includes("index.html") || !pages.includes("starter-v07.html")) throw Error("Missing release entry point");
if (readdirSync("dist", { recursive: true }).some(path => path.endsWith(".map"))) throw Error("Source maps must not ship");
for (const page of pages) {
    const html = readFileSync("dist/" + page, "utf8");
    for (const [, asset] of html.matchAll(/(?:src|href)="\.\/(bundle\/[^"]+)"/g)) {
        if (!existsSync("dist/" + asset)) throw Error("Missing deployed asset: " + asset);
    }
}
console.log("Verified distribution files.");
