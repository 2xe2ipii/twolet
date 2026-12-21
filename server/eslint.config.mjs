import js from "../client/node_modules/@eslint/js/src/index.js";
import globals from "../client/node_modules/globals/index.js";

export default [
  {
    files: ["src/**/*.js", "test/**/*.js"],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      globals: globals.node,
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["src/**/*.js"],
    ignores: ["src/match.js"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: 'MemberExpression[property.name="forfeited"]',
          message:
            "Inspect forfeit state via server/src/match.js helpers (e.g. hasMatchForfeit) instead of reading .forfeited outside match.js.",
        },
      ],
    },
  },
];
