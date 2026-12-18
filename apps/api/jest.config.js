/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  // Nest 12 is ESM-only, so tests run as native ESM.
  extensionsToTreatAsEsm: ['.ts'],
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: { '^.+\\.ts$': ['ts-jest', { useESM: true }] },
  // The DynamoDB adapters run against DynamoDB Local, in jest.dynamodb.config.js.
  testPathIgnorePatterns: ['/node_modules/', '\\.dynamodb\\.spec\\.ts$'],
  collectCoverageFrom: ['**/*.ts', '!main.ts', '!lambda.ts', '!**/*.spec.ts', '!**/dynamodb-*.ts'],
  coverageDirectory: '../coverage',
  coverageReporters: ['text', 'json-summary', 'lcov'],
  coverageThreshold: { global: { statements: 80, branches: 80, functions: 80, lines: 80 } },
};
