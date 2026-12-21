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
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
];
