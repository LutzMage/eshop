// Bundles the built API (dist/) into one ESM file for Lambda: dist-lambda/index.mjs.
import { cpSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const outdir = 'dist-lambda';
rmSync(outdir, { recursive: true, force: true });

await build({
  entryPoints: { index: 'dist/lambda.js' },
  outdir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  minify: true,
  // Nest and Swagger read class names (logger contexts, schema names).
  keepNames: true,
  sourcemap: true,
  // The Lambda runtime ships the AWS SDK v3. The rest are optional packages Nest and Swagger
  // only load for transports and adapters this app doesn't use.
  external: [
    '@aws-sdk/*',
    '@nestjs/microservices',
    '@nestjs/microservices/*',
    '@nestjs/websockets/*',
    '@fastify/static',
  ],
  // Bundled CommonJS packages call require() and read __dirname, which ESM doesn't define.
  banner: {
    js: [
      "import { createRequire as __createRequire } from 'node:module';",
      "import { dirname as __pathDirname } from 'node:path';",
      "import { fileURLToPath as __fileURLToPath } from 'node:url';",
      'const require = __createRequire(import.meta.url);',
      'const __filename = __fileURLToPath(import.meta.url);',
      'const __dirname = __pathDirname(__filename);',
    ].join('\n'),
  },
  logLevel: 'warning',
});

// Swagger UI serves its files from swagger-ui-dist's folder, which in the bundle is __dirname.
const swaggerUi = createRequire(import.meta.url)('swagger-ui-dist').getAbsoluteFSPath();
// Its source maps are most of the folder and aren't needed to serve the docs.
cpSync(swaggerUi, outdir, { recursive: true, filter: (path) => !path.endsWith('.map') });
