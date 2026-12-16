// Prints each app's Jest coverage as a Markdown table, for the CI job summary and the README.
import { existsSync, readFileSync } from 'node:fs';

const apps = ['api', 'web'];
const metrics = ['statements', 'branches', 'functions', 'lines'];

console.log('## Coverage\n');
console.log('| App | Statements | Branches | Functions | Lines |');
console.log('| --- | --- | --- | --- | --- |');
for (const app of apps) {
  const file = `apps/${app}/coverage/coverage-summary.json`;
  if (!existsSync(file)) {
    console.log(`| ${app} | no report | | | |`);
    continue;
  }
  const { total } = JSON.parse(readFileSync(file, 'utf8'));
  console.log(`| ${app} | ${metrics.map((metric) => `${total[metric].pct}%`).join(' | ')} |`);
}
