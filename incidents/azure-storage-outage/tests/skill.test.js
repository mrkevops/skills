'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const skill = read('SKILL.md');
const queries = fs.readdirSync(path.join(root, 'queries')).filter((f) => f.endsWith('.kql'));

test('frontmatter name matches the directory', () => {
  assert.match(skill, new RegExp(`^---\\nname: ${path.basename(root)}\\ndescription: `));
});

test('queries on disk and in SKILL.md are the same set', () => {
  const listed = new Set(skill.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.kql/g));
  assert.deepStrictEqual([...listed].sort(), [...queries].sort());
});

test('each query is the one named by its file, with no management command', () => {
  for (const file of queries) {
    const body = read('queries', file);
    assert.ok(body.includes(file.replace('.kql', '')), `${file}: recommendationId`);
    const code = body.split('\n').filter((l) => !l.trim().startsWith('//'));
    assert.ok(!code.some((l) => l.trim().startsWith('.')), `${file}: management command`);
  }
});

test('APRL license travels with the queries', () => {
  assert.match(read('queries', 'LICENSE-APRL'), /MIT License[\s\S]*Microsoft Corporation/);
});

test('incident data is valid JSON with its source', () => {
  const data = JSON.parse(read('data.json'));
  assert.strictEqual(data.tracking_id, 'YG6T-SK8');
  assert.match(data.source.url, /^https:\/\/azure\.status\.microsoft\//);
});
