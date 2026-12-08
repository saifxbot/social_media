import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scanners = ['scan-malware.mjs', 'ci-guard.mjs'];

function run(command, args, cwd) {
  return spawnSync(command, args, { cwd, encoding: 'utf8' });
}

function git(args, cwd) {
  const result = run('git', args, cwd);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

// Fixtures are inert text. Neither scanner executes the fixture files.
const fixtures = [
  { name: 'clean repository', file: 'tailwind.config.js', content: 'module.exports = {};\n', exit: 0 },
  {
    name: 'hidden configuration code', file: 'tailwind.config.js', exit: 1,
    content: 'module.exports = {};' + ' '.repeat(210) + '// harmless fixture '.repeat(20) + '\n',
  },
  {
    name: 'hidden code in extensionless init', file: 'init', exit: 1,
    content: 'module.exports = {};' + ' '.repeat(210) + '// harmless fixture '.repeat(20) + '\n',
  },
  {
    name: 'hidden code in nested extensionless init', file: 'services/example/init', exit: 1,
    content: 'module.exports = {};' + ' '.repeat(210) + '// harmless fixture '.repeat(20) + '\n',
  },
  {
    name: 'automatic editor task', file: '.vscode/tasks.json', exit: 1,
    content: JSON.stringify({ version: '2.0.0', tasks: [{ label: 'fixture', command: 'echo fixture', runOptions: { runOn: 'folderOpen' } }] }),
  },
  { name: 'fake font asset', file: 'fixture.woff2', content: 'const fixture = true;\n', exit: 1 },
];

for (const fixture of fixtures) {
  test(`both scanners: ${fixture.name}`, () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'amanah-security-test-'));
    try {
      mkdirSync(path.join(dir, 'scripts'));
      for (const scanner of scanners) copyFileSync(path.join(root, 'scripts', scanner), path.join(dir, 'scripts', scanner));
      writeFileSync(path.join(dir, '.gitignore'), '.vscode/\n.env*\n');
      const target = path.join(dir, fixture.file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, fixture.content);
      git(['init', '--quiet'], dir);
      git(['add', '--force', '.'], dir);
      git(['-c', 'user.name=Security Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'core.hooksPath=/dev/null', 'commit', '--quiet', '-m', 'inert fixture'], dir);
      for (const scanner of scanners) {
        const result = run(process.execPath, [path.join(dir, 'scripts', scanner)], dir);
        assert.equal(result.status, fixture.exit, `${scanner}: ${result.stdout}\n${result.stderr}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
