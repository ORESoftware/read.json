'use strict';

const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const cli = path.join(root, 'dist', 'cli.js');

const run = (args, options = {}) => cp.spawnSync(
  process.execPath,
  [cli, ...args],
  {
    cwd: options.cwd || root,
    encoding: 'utf8',
    input: options.input,
    env: {...process.env, FORCE_COLOR: '0'},
  },
);

test('file mode preserves zero, false, empty-string, and null values', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'read-json-falsy-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'values.json');
  fs.writeFileSync(file, JSON.stringify({zero: 0, disabled: false, empty: '', nothing: null}));

  for (const [key, expected] of [
    ['zero', '0'],
    ['disabled', 'false'],
    ['empty', ''],
    ['nothing', 'null'],
  ]) {
    const result = run(['-f', file, '-k', key]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trimEnd(), expected, `unexpected value for ${key}`);
  }
});

test('stdin mode resolves nested object and array key paths without eval', () => {
  const result = run(
    ['-k', 'teams.1.members.0.name'],
    {
      input: JSON.stringify({
        teams: [
          {members: [{name: 'alpha'}]},
          {members: [{name: 'bravo'}]},
        ],
      }),
    },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'bravo');
});

test('missing paths fail closed unless --ignore-missing is explicit', () => {
  const input = JSON.stringify({present: true});
  const denied = run(['-k', 'missing.child'], {input});
  assert.equal(denied.status, 2);
  assert.match(denied.stderr, /Key path was not found: missing\.child/);

  const ignored = run(['-k', 'missing.child', '--ignore-missing'], {input});
  assert.equal(ignored.status, 0, ignored.stderr);
  assert.equal(ignored.stdout, '\n');
});
