// A small lint: only mistakes that have caused real bugs here (duplicate names, constants reassigned,
// dead code). Run it with: npx eslint@9 .
const common = {
  'no-redeclare': 'error',
  'no-dupe-keys': 'error',
  'no-dupe-else-if': 'error',
  'no-dupe-class-members': 'error',
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-import-assign': 'error',
  'no-unreachable': 'warn',
  'no-self-assign': 'warn',
  'no-unsafe-finally': 'error',
  'no-unused-labels': 'warn',
  'no-cond-assign': ['error', 'except-parens'],
  'use-isnan': 'error',
  'valid-typeof': 'error',
};
module.exports = [
  { ignores: ['node_modules/**', 'dist/**', 'installer-ui/**', 'docs/**'] },
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 2023, sourceType: 'commonjs' }, rules: common },
  // the page code is one big classic script, not a module
  { files: ['renderer/**/*.js'], languageOptions: { ecmaVersion: 2023, sourceType: 'script' }, rules: common },
];
