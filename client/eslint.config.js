import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/types.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'Literal[value="1v1"]',
          message:
            'Keep legacy wire mode "1v1" inside src/types.ts (GAME_MODES / isDuelMode).',
        },
        {
          selector: "JSXText[value=/Game Over|Classic 1v1/i]",
          message:
            'Use GLOSSARY.md domain terms ("Match Over", "Duel Sprint") instead of avoided UI labels.',
        },
      ],
    },
  },
]);
