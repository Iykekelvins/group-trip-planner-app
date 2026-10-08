import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

// One config for the whole repo; each package runs `eslint .` and ESLint finds this file.
export default defineConfig(
  { ignores: ["**/dist/**", "**/.next/**", "**/drizzle/**", "spike/**"] },
  js.configs.recommended,
  // Type-aware rules use TypeScript's type info, e.g. to catch an un-awaited promise
  // (a payment write that fails silently).
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["apps/api/drizzle.config.ts", "apps/api/vitest.config.ts"] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  { files: ["**/*.{js,mjs}"], extends: [tseslint.configs.disableTypeChecked] },
);
