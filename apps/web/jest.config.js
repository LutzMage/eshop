/** @type {import('jest').Config} */
export default {
  // jsdom plus Node's own fetch, Request, Response and AbortController, which RTK Query needs.
  testEnvironment: 'jest-fixed-jsdom',
  roots: ['<rootDir>/src'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  transform: {
    // Transpile only (type checks run in `tsc -b`); CommonJS output for Jest's runtime.
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          jsx: 'react-jsx',
          module: 'commonjs',
          esModuleInterop: true,
          isolatedModules: true,
        },
      },
    ],
  },
  moduleNameMapper: {
    '/shared/productImages$': '<rootDir>/test/productImages.cjs',
    '\\.module\\.css$': 'identity-obj-proxy',
    '\\.(css|png|jpe?g|svg|webp|avif)(\\?.*)?$': '<rootDir>/test/fileStub.cjs',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.tsx',
    '!src/shared/productImages.ts', // Vite-only; replaced by a stub in tests
    '!src/**/*.d.ts',
  ],
  coverageReporters: ['text', 'json-summary', 'lcov'],
  coverageThreshold: { global: { statements: 80, branches: 80, functions: 80, lines: 80 } },
};
