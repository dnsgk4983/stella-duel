import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { compileAsync } from "sass";

const root = fileURLToPath(new URL("../", import.meta.url));
const allowed_pages = /^(?:index|arena-legacy|duel-theater|oshi-duel(?:-legacy)?|starter-v07)\.html$/;
const file_types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".webp": "image/webp"
};

function target_path(pathname) {
    const name = pathname === "/" ? "index.html" : pathname.slice(1);
    if (allowed_pages.test(name)) return { file: "src/pages/" + name, type: ".html" };
    if (/^styles\/[a-zA-Z0-9_-]+\.css$/.test(name)) {
        return { file: "src/" + name.replace(/\.css$/, ".scss"), type: ".css", compile: true };
    }
    if (/^src\/(views|game)\/[a-zA-Z0-9_/-]+\.m?js$/.test(name)) return { file: name, type: extname(name) };
    if (/^art\/[a-zA-Z0-9_-]+\.webp$/.test(name)) return { file: "public/" + name, type: ".webp" };
    return null;
}

export function start_server(port) {
    const server = createServer(async (request, response) => {
        if (request.method !== "GET" && request.method !== "HEAD") {
            response.writeHead(405, { Allow: "GET, HEAD" });
            response.end();
            return;
        }
        try {
            const url = new URL(request.url, "http://127.0.0.1");
            const target = target_path(decodeURIComponent(url.pathname));
            if (!target) {
                response.writeHead(404);
                response.end("Not found");
                return;
            }
            const file = resolve(root, target.file);
            if (!file.startsWith(resolve(root) + sep)) throw Error("Invalid request path");
            const payload = target.compile ? (await compileAsync(file, { style: "expanded" })).css : await readFile(file);
            response.writeHead(200, { "Content-Type": file_types[target.type], "Cache-Control": "no-store" });
            response.end(request.method === "HEAD" ? undefined : payload);
        } catch (error) {
            if (error.code === "ENOENT") {
                response.writeHead(404);
                response.end("Not found");
            } else {
                console.error(error.message);
                response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
                response.end("파일을 준비하지 못했어요.");
            }
        }
    });
    server.on("error", (error) => {
        console.error(error.code === "EADDRINUSE" ? "포트 " + port + "가 이미 사용 중이에요." : error.message);
        process.exitCode = 1;
    });
    server.listen(port, "127.0.0.1", () => console.log("스텔라 듀얼: http://localhost:" + port + "/"));
}
