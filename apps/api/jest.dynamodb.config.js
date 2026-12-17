import base from './jest.config.js';

/** The DynamoDB adapters against DynamoDB Local (npm run dynamodb:local, or CI's service). */
/** @type {import('jest').Config} */
export default {
  ...base,
  testRegex: '.*\\.dynamodb\\.spec\\.ts$',
  testPathIgnorePatterns: ['/node_modules/'],
  collectCoverageFrom: ['**/dynamodb-*.ts'],
  coverageDirectory: '../coverage/dynamodb',
};
