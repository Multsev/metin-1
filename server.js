import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const dirArg = args.find((arg) => arg.startsWith("--dir="));
const root = resolve(fileURLToPath(new URL(dirArg ? `./${dirArg.slice(6)}` : "./", import.meta.url)));
const port = Number(process.env.PORT || 5173);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const candidate = resolve(join(root, normalize(pathname)));
    if (!candidate.startsWith(`${root}/`) && candidate !== root) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }
    const content = await readFile(candidate);
    response.writeHead(200, {
      "Content-Type": types[extname(candidate)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(content);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Metin 1: http://127.0.0.1:${port}`);
});
