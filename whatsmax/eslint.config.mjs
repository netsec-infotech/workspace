import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated/vendored assets that are not project source. The documentation
    // lives in its own VuePress workspace, so its markdown sources, build output
    // and toolchain are all outside this config's remit.
    "coverage/**",
    "documentations/**",
    "cloud-docs/**",
    "CodeCanyon/**",
  ]),
  {
    // `_name` marks a deliberately unused binding — interface-mandated params
    // and destructured leftovers — which is otherwise flagged project-wide.
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          args: "all",
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    // CommonJS launcher shims documented as `node scripts/<name>`; they run on a
    // bare install without a bundler, so `require()` is the only option.
    files: ["scripts/**/*.js"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
]);

export default eslintConfig;
