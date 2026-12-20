// Deliberately narrow. The job here is not style — it is catching the class
// of bug that reached production on 20 Dec: an identifier used but never
// declared, which builds cleanly and then throws at render, unmounting the
// screen and showing the user nothing.
import globals from 'globals';

export default [
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.es2021 },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    linterOptions: { reportUnusedDisableDirectives: true },
    rules: {
      'no-undef': 'error',
      'no-dupe-keys': 'error',
      'no-unreachable': 'error',
      'no-const-assign': 'error',
      'no-dupe-args': 'error',
      'no-cond-assign': 'error',
    },
  },
];
