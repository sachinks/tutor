import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: [".next/**", "node_modules/**", "coverage/**", "next-env.d.ts", "src/core/api-schema.d.ts",
      "test-results/**", "playwright-report/**", "blob-report/**"] },
];

export default config;
