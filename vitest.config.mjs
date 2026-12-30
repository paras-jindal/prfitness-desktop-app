import path from "path";
import { defineConfig } from "vitest/config";
import { transformWithOxc } from "vite";
import react from "@vitejs/plugin-react";

function jsAsJsxPlugin() {
  return {
    name: "js-as-jsx",
    enforce: "pre",
    async transform(code, id) {
      if (!id.endsWith(".js") || id.includes("node_modules")) return null;
      const result = await transformWithOxc(code, id, {
        lang: "jsx",
        jsx: { runtime: "automatic" },
      });
      return { code: result.code, map: result.map };
    },
  };
}

export default defineConfig({
  plugins: [jsAsJsxPlugin(), react({ include: /\.[jt]sx?$/ })],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/__tests__/setup.js"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.js", "src/components/**/*.js", "src/app/**/*.js"],
      exclude: ["src/__tests__/**", "src/app/layout.js"],
    },
  },
});
