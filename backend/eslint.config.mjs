import js from "@eslint/js";
import nodePlugin from "eslint-plugin-node";
import globals from "globals";

export default [
  // k6 load-test scripts are ES modules run by k6, not Node.
  { ignores: ["loadtest/**"] },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: "commonjs",
      globals: {
        // Every Node built-in global (AbortController, FormData, Blob, Response, setImmediate, performance...):
        // they were reported as undefined (31 false errors, 6 Dec 2026).
        ...globals.node,
        require: "readonly",
        module: "readonly",
        process: "readonly",
        __dirname: "readonly",
        console: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        fetch: "readonly",
        Buffer: "readonly",
        exports: "writable",
        URL: "readonly"
      }
    },
    plugins: {
      node: nodePlugin
    },
    rules: {
      "no-unused-vars": [
        "warn",
        {
          "argsIgnorePattern": "^_",
          "varsIgnorePattern": "^_"
        }
      ],
      "no-undef": "error",
      // Input sanitizers deliberately match control / invisible characters and emoji sequences.
      "no-control-regex": "off",
      "no-irregular-whitespace": ["error", { "skipRegExps": true, "skipStrings": true, "skipTemplates": true }],
      "no-misleading-character-class": "warn",
      "no-empty": "off"
    }
  }
];
