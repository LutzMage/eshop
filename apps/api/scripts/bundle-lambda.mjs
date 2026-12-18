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

// @nestjs/swagger finds Swagger UI with a require() made at runtime, which esbuild can't follow,
// so swagger-ui-dist ships as a real package next to the bundle. Its source maps stay behind.
const swaggerUi = createRequire(import.meta.url)('swagger-ui-dist').getAbsoluteFSPath();
cpSync(swaggerUi, `${outdir}/node_modules/swagger-ui-dist`, {
  recursive: true,
  filter: (path) => !path.endsWith('.map'),
});
