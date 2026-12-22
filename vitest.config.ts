import { defineConfig } from "vitest/config";
import { releaseNotesPlugin } from "./apps/web/release-notes-plugin";

export default defineConfig({
  plugins: [releaseNotesPlugin()],
  test: {
    include: [
      "packages/*/test/**/*.test.ts",
      "apps/*/test/**/*.test.{ts,tsx}",
      "scripts/**/*.test.mjs",
    ],
    environment: "node",
  },
});
