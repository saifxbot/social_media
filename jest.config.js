const nextJest = require('next/jest');

const createJestConfig = nextJest({
  dir: './',
});

const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'],
  // services/media-tiering is a Cloudflare Worker with its own Vitest suite.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/services/media-tiering/'],
};

module.exports = createJestConfig(customJestConfig);
