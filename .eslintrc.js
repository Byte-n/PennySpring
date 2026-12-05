module.exports = {
  root: true,
  extends: '@react-native',
  ignorePatterns: [
    '**/build/',
    '**/dist/',
    '**/docs-dist/',
    '**/drizzle/migrations.js',
  ],
  rules: {
    'react-hooks/exhaustive-deps': 0,
  },
};
