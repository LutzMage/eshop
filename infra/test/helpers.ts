import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Stand-ins for the Lambda bundle and the web build, so the tests need no build first. */
export function buildFolders(): { lambdaCode: string; webBuild: string } {
  const root = mkdtempSync(join(tmpdir(), 'yuno-infra-'));
  const lambdaCode = join(root, 'dist-lambda');
  const webBuild = join(root, 'web-dist');
  mkdirSync(lambdaCode);
  mkdirSync(webBuild);
  writeFileSync(join(lambdaCode, 'index.mjs'), 'export const handler = async () => ({});\n');
  writeFileSync(join(webBuild, 'index.html'), '<!doctype html><title>Yuno</title>\n');
  return { lambdaCode, webBuild };
}

export const PROVIDER = {
  paymentsProviderApiUrl: 'https://provider.example.test/v1',
  paymentsProviderPublicKey: 'pub_test_dummy',
};
