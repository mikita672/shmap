// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*'],
  },
  {
    files: ['.maestro/scripts/**/*.js'],
    languageOptions: {
      globals: { http: 'readonly', json: 'readonly', output: 'writable' },
    },
  },
]);
