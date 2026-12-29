// ESLint для приложения (mobile/): конфиг Expo; сайт проверяется своим конфигом в корне (mobile там исключён).
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "android/*", "ios/*", ".expo/*", "scripts/*"],
  },
  {
    settings: { "import/resolver": { typescript: { project: "./tsconfig.json" } } },
    rules: {
      // Общий код сайта (@/ → ../) и алиасы tsconfig — резолвер Expo их не видит, проверяет TypeScript.
      "import/no-unresolved": "off",
    },
  },
]);
