import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["coverage/**"] },
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts"],
    rules: {
      // Same bill in, same findings out: core never touches the outside world.
      "no-restricted-imports": [
        "error",
        {
          patterns: ["@bill-check/server", "next", "next/*", "react", "node:*"],
        },
      ],
      "no-restricted-globals": ["error", "fetch", "process"],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now" },
        { object: "Math", property: "random" },
      ],
    },
  },
);
