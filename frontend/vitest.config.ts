import {resolve} from "path";
import {defineConfig} from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: {
        url: "http://localhost", // Or any other valid URL
      },
    },
    globals: true,
    setupFiles: ["./app/lib/api/__tests__/setup.ts"],
  },
  resolve: {
    alias: {
      "~": resolve(__dirname, "./app"),
    },
  },
});
