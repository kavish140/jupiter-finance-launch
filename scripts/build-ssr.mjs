import { build } from "vite";
import { readdir, readFile, unlink, writeFile } from "node:fs/promises";

// The client build resolves hashed assets in the HTML shell. Embed that shell
// in the Pages advanced-mode Worker so there is no static SPA fallback.
if (process.argv.includes("--fixture")) {
  Object.assign(process.env, {
    VITE_SUPABASE_URL: "http://127.0.0.1:9834",
    VITE_SUPABASE_ANON_KEY: "local-anon",
    VITE_EMAILJS_SERVICE_ID: "test-service",
    VITE_EMAILJS_TEMPLATE_ID: "test-template",
    VITE_EMAILJS_PUBLIC_KEY: "test-public",
    VITE_ADMIN_PAGE_PASSWORD: "local-test",
  });
}
await build();
const template = await readFile("dist/index.html", "utf8");
for (const marker of ["<!--ssr-head-->", "<!--ssr-body-->"]) {
  if (!template.includes(marker)) throw new Error("Missing template marker " + marker);
}
await build({
  define: {
    __HTML_TEMPLATE__: JSON.stringify(template),
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    ssr: "src/entry-server.tsx",
    emptyOutDir: false,
    copyPublicDir: false,
    rollupOptions: { output: { entryFileNames: "_worker.js", inlineDynamicImports: true } },
  },
});
await unlink("dist/index.html");

// Send static files directly to Pages, including existing public subdirectories.
const assets = await readdir("public", { withFileTypes: true });
const exclude = ["/assets/*"];
for (const asset of assets) {
  if (asset.name.startsWith("_")) continue;
  exclude.push("/" + asset.name + (asset.isDirectory() ? "/*" : ""));
}
await writeFile("dist/_routes.json", JSON.stringify({ version: 1, include: ["/*"], exclude }));
