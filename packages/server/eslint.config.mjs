import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["coverage/**"] },
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["next", "next/*", "react"] },
      ],
    },
  },
);
