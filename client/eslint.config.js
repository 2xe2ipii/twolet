import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

const SMALL_TYPEWRITER =
  "/text-(\\[1[01]px\\]|xs).*font-typewriter|font-typewriter.*text-(\\[1[01]px\\]|xs)/";

const srcRestrictions = [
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
  // Small labels are plain sans-serif (ADR-0002)
  ...["Literal[value=SMALL]", "TemplateElement[value.raw=SMALL]"].map(
    (selector) => ({
      selector: selector.replace("SMALL", SMALL_TYPEWRITER),
      message:
        "Small labels use font-sans (ADR-0002). For a deliberate collage scrap, disable this line and say why.",
    })
  ),
];

export default defineConfig([
  globalIgnores(["dist", ".browser-test"]),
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
      "no-restricted-syntax": ["error", ...srcRestrictions],
    },
  },
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      // Replaces the list above for these files, so it repeats it
      "no-restricted-syntax": [
        "error",
        ...srcRestrictions,
        {
          selector:
            'CallExpression[callee.property.name="sort"] MemberExpression[property.name="score"]',
          message:
            "Order Royale players with rankRoyalePlayers (src/state/roomClient.ts), so Forfeits and ties rank the same on every screen.",
        },
      ],
    },
  },
]);
