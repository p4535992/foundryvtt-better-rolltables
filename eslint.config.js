/**
 * Configure JavaScript linting for Foundry, Node and development scripts.
 * @module
 */

import js from "@eslint/js";
import globals from "globals";

const foundryGlobals = Object.fromEntries(
  ["Hooks", "game", "ui", "foundry", "CONFIG", "CONST", "canvas", "Handlebars", "BUILD_MODE"].map((name) => [
    name,
    "readonly",
  ]),
);

export default [
  {
    ignores: [
      "node_modules/**",
      "wiki/backups/**",
      "dist/**",
      ".generated/**",
      "artifacts/**",
      ".release-stage/**",
      ".vite-cache/**",
      "coverage/**",
      ".test-tmp/**",
      "src/scripts/lib/libwrapper-shim.js",
      "src/scripts/rolltables/libs/name-search/{fuse,fuzzysort}.js",
    ],
  },
  js.configs.recommended,
  {
    files: ["**/*.{js,mjs,cjs}"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module" },
    rules: {
      "array-callback-return": "error",
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": "off",
      "no-duplicate-imports": ["error", { includeExports: true }],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-new-wrappers": "error",
      "no-throw-literal": "error",
      "no-var": "error",
      "no-void": ["error", { allowAsStatement: true }],
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["src/**/*.{js,mjs}"],
    languageOptions: { globals: { ...globals.browser, ...foundryGlobals } },
  },
  {
    files: ["src/scripts/rolltables/**/*.js"],
    languageOptions: {
      globals: {
        ...globals.jquery,
        ...Object.fromEntries(
          [
            "Actor",
            "ActorSheet",
            "Cards",
            "Scene",
            "PlaylistSound",
            "TokenDocument",
            "User",
            "ChatMessage",
            "CompendiumCollection",
            "Dialog",
            "Document",
            "DocumentSheet",
            "FilePicker",
            "Folder",
            "FormApplication",
            "Item",
            "JournalEntry",
            "JournalEntryPage",
            "Macro",
            "Roll",
            "RollTable",
            "RollTableConfig",
            "RollTables",
            "SearchFilter",
            "TableResult",
            "TextEditor",
            "Token",
            "fromUuid",
            "fromUuidSync",
            "getDocumentClass",
            "renderTemplate",
            "saveDataToFile",
          ].map((name) => [name, "readonly"]),
        ),
      },
    },
  },
  {
    files: ["build/**/*.{js,mjs,cjs}", "tests/**/*.{js,mjs,cjs}", "*.config.{js,mjs,cjs}"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.cjs"],
    languageOptions: { sourceType: "commonjs" },
  },
];
