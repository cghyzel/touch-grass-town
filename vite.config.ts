/// <reference types="vitest/config" />
import { defineConfig } from "vite";

export default defineConfig({
  base: "/touch-grass-town/",
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
