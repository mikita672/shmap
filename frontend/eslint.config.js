// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const HARD_CODED_COLOR =
  '/(^|\\[)(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(\\]|$)|(rgb|hsl)a?\\()/i';
const HARD_CODED_COLOR_MESSAGE =
  'Use a theme class such as text-brand, or add the color to lib/theme-colors.ts.';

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
  {
    files: [
      '{app,components,hooks,lib,providers}/**/*.{ts,tsx}',
      'modules/*/src/**/*.{ts,tsx}',
    ],
    ignores: ['lib/theme-colors.ts', 'lib/map-style/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=${HARD_CODED_COLOR}]`,
          message: HARD_CODED_COLOR_MESSAGE,
        },
        {
          selector: `TemplateElement[value.raw=${HARD_CODED_COLOR}]`,
          message: HARD_CODED_COLOR_MESSAGE,
        },
      ],
    },
  },
]);
