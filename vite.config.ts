import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
export default defineConfig(({ mode, isSsrBuild }) => ({
    base: "/",
    server: {
      host: "::",
      port: 8080,
      hmr: {
        overlay: false,
      },
    },
    plugins: [react()],
    ssr: { target: "webworker", noExternal: true },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    esbuild: { drop: mode === "production" && !isSsrBuild ? ["console"] : [] },
    build: {
      target: "esnext",
      minify: "esbuild",
      rollupOptions: {
        output: {
          manualChunks: isSsrBuild ? undefined : {
            "vendor-react": ["react", "react-dom"],
            "vendor-ui": ["@radix-ui/react-accordion", "@radix-ui/react-dialog"],
            "vendor-router": ["react-router-dom"],
          },
        },
      },
      cssCodeSplit: true,
      reportCompressedSize: true,
      chunkSizeWarningLimit: 500,
    },
    optimizeDeps: {
      include: ["react", "react-dom", "react-router-dom"],
    },
}));
