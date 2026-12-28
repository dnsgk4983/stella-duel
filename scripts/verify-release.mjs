import { readdirSync, readFileSync, lstatSync } from "node:fs";
import { createHash } from "node:crypto";

const pages = ["index", "starter-v07", "arena-legacy", "duel-theater", "oshi-duel-legacy", "oshi-duel"];
const allowed = new Set(pages.map(name => name + ".html"));
const policy = "default-src 'none'; base-uri 'none'; object-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; form-action 'self'";
for (const page of pages) {
    const html = readFileSync("dist/" + page + ".html", "utf8");
    const head = html.slice(0, html.indexOf("</head>"));
    if (!head.includes('<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + policy + '"><meta name="referrer" content="no-referrer">')) {
        throw Error("Missing page security policy: " + page);
    }
    for (const [, file] of html.matchAll(/(?:src|href)="\.\/(bundle\/[^"]+)"/g)) {
        const hash = /^bundle\/([0-9a-f]{12})\.(?:css|js)$/.exec(file)?.[1];
        if (!hash) throw Error("Invalid bundle name: " + file);
        const bytes = readFileSync("dist/" + file);
        if (createHash("sha256").update(bytes).digest("hex").slice(0, 12) !== hash) throw Error("Incorrect bundle digest: " + file);
        allowed.add(file);
    }
}
for (const file of readdirSync("dist", {recursive:true})) {
    const name = file.replaceAll("\\", "/");
    const stat = lstatSync("dist/" + file);
    if (stat.isDirectory() && (name === "art" || name === "bundle")) continue;
    if (!stat.isFile() || !(allowed.has(name) || /^art\/[\w-]+\.webp$/.test(name))) throw Error("Unexpected release file: " + name);
}
console.log("Verified distribution files, page policies and bundle digests.");
