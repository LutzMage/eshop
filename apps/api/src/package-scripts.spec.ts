import { readFileSync } from 'node:fs';

const { scripts } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { scripts: Record<string, string> };

// npm runs scripts with cmd.exe on Windows, which has no `VAR=value cmd` and no single quotes.
it.each(Object.entries(scripts))('the %s script runs in any shell', (_name, script) => {
  expect(script).not.toMatch(/(^|[\s;&|])[A-Za-z_]\w*=/);
  expect(script).not.toContain("'");
});
