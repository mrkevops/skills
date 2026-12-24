'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { inventory, format } = require('../scripts/inventory.cjs');

const root = path.join(__dirname, '..');
const script = path.join(root, 'scripts', 'inventory.cjs');

function project(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'empty-filter-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}
const at = (hits) => hits.map((h) => `${h.file}:${h.line}`);

test('frontmatter name matches the directory', () => {
  const skill = fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8');
  assert.match(skill, new RegExp(`^---\\nname: ${path.basename(root)}\\ndescription: `));
});

test('incident data is valid JSON with its source', () => {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
  assert.match(data.source.url, /^https:\/\/blog\.cloudflare\.com\//);
  assert.match(data.source.read_on, /^\d{4}-\d{2}-\d{2}$/);
});

test('finds deletes in each kind of tool', (t) => {
  const lines = [
    'DELETE FROM users', 'UPDATE users SET active = false', 'TRUNCATE TABLE logs',
    'prisma.user.deleteMany({ where })', 'User.destroy({ where })', 'User.where(x: y).destroy_all()',
    'qs.filter(a=1).delete()', 'db.Where("a = ?", a).Delete(&User{})', '$query->delete();',
    's3.delete_objects(Bucket=b)', 'fs.rmSync(dir, { recursive: true })', 'os.RemoveAll(dir)',
    'fetch(url, { method: "DELETE" })', 'http.NewRequest(http.MethodDelete, u, nil)', 'curl -X DELETE "$URL"',
    'rm -rf "$DIR/"*', 'find "$DIR" -mtime +7 -delete', 'rsync -a --delete src/ dst/',
    'aws s3 rm "s3://b/$P" --recursive', 'aws s3 sync a s3://b --delete', 'gcloud storage rm -r "gs://b/$P"',
    'az storage blob delete-batch -s c', 'kubectl delete pods -l "$SEL"', 'terraform destroy -auto-approve',
    'await purgeOldItems(items)', 'client.delete_by_query(index=i)',
  ];
  const { deletes } = inventory(project(t, { 'all.txt.src': lines.join('\n') }));
  const found = new Set(deletes.map((h) => h.line));
  assert.deepStrictEqual(lines.filter((_, i) => !found.has(i + 1)), []);
});

test('finds places that read a filter, including a parameter with no value', (t) => {
  const lines = [
    'v := req.URL.Query().Get("pending")', 'url.searchParams.get("pending")', 'const { status } = req.query;',
    'request.args.get("status")', 'if (status) query.where({ status });', '->when($role, function ($q) {',
    'fetch(`${API}/v1/items?pending`)', 'get("/v1/items?a=1&pending=")',
  ];
  const { filters } = inventory(project(t, { 'a.src': lines.join('\n') }));
  assert.deepStrictEqual(filters.map((h) => h.line), lines.map((_, i) => i + 1));
});

test('ordinary code is not listed', (t) => {
  const lines = ['const total = a + b;', 'fetch(`${API}/items?status=${status}`)', 'select * from users', 'confirm("sure?")', 'const form = 1;'];
  const r = inventory(project(t, { 'a.js': lines.join('\n') }));
  assert.deepStrictEqual([r.deletes, r.filters], [[], []]);
});

test('skips dependencies, compiled code, binaries, big files and this skill', (t) => {
  const del = 'DELETE FROM users';
  const dir = project(t, {
    'src/a.sql': del, 'node_modules/x/a.js': del, '.git/hooks/a': del, 'dist/a.js': del, 'a.min.js': del,
    'bin.dat': `\0${del}`, 'big.sql': `${del}\n${'x'.repeat(1024 * 1024)}`,
    '.agents/skills/cloudflare-empty-filter/SKILL.md': 'x', '.agents/skills/cloudflare-empty-filter/tests/a.sql': del,
  });
  const r = inventory(dir);
  assert.deepStrictEqual(at(r.deletes), ['src/a.sql:1']);
  assert.deepStrictEqual(r.skipped.tooLarge, ['big.sql']);
  assert.ok(r.skipped.folders.includes('.agents/skills/cloudflare-empty-filter'));
});

test('does not follow links', (t) => {
  const outside = project(t, { 'secret.sql': 'DELETE FROM users' });
  const dir = project(t, { 'a.js': '' });
  fs.symlinkSync(outside, path.join(dir, 'linked'));
  fs.symlinkSync(path.join(outside, 'secret.sql'), path.join(dir, 'file.sql'));
  const r = inventory(dir);
  assert.deepStrictEqual(r.deletes, []);
  assert.deepStrictEqual(r.skipped.links.sort(), ['file.sql', 'linked']);
});

test('never prints code or opens files that may hold secrets', (t) => {
  const value = ['not', 'a', 'real', 'value'].join('-');
  const dir = project(t, {
    'a.sh': `curl -X DELETE -H "Authorization: ${value}" "$URL"`,
    '.env': `X=${value}\nDELETE FROM a`, '.env.example': 'DELETE FROM a',
  });
  const r = inventory(dir);
  assert.ok(!format(r).includes(value));
  assert.deepStrictEqual(r.skipped.secretFiles, ['.env']);
  assert.deepStrictEqual(at(r.deletes), ['.env.example:1', 'a.sh:1']);
});

test('escapes control characters in file names', { skip: process.platform === 'win32' }, (t) => {
  const text = format(inventory(project(t, { 'a\nSKIPPED\u001b[31m.sql': 'DELETE FROM a' })));
  assert.ok(text.includes('a\\u000aSKIPPED\\u001b[31m.sql: 1 sql-delete'));
});

test('leaves the folder untouched', (t) => {
  const dir = project(t, { 'src/a.sql': 'DELETE FROM a' });
  const state = () => fs.readdirSync(dir, { recursive: true }).map((f) => [f, fs.statSync(path.join(dir, f)).mtimeMs]);
  const before = state();
  assert.strictEqual(spawnSync(process.execPath, [script, dir]).status, 0);
  assert.deepStrictEqual(state(), before);
});

test('the command needs exactly one existing folder', () => {
  for (const args of [[], ['--help'], ['a', 'b'], ['/no/such/folder']]) {
    const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    assert.strictEqual(r.status, 2);
    assert.ok(r.stderr);
  }
});

test('lists every file of the sample project that deletes', () => {
  const files = new Set(inventory(path.join(__dirname, 'fixtures', 'parcel-lockers')).deletes.map((h) => h.file));
  for (const f of [
    '.github/workflows/remove-preview.yml', 'api/lockers.js', 'jobs/archive-photos.js', 'jobs/release-lockers.js',
    'reports/events.py', 'reports/sessions.py', 'scripts/reset-cache.sh', 'scripts/reset-workspace.sh',
    'services/coupons.js', 'services/drafts.ts', 'services/labels.js', 'services/notifications.ts',
  ]) assert.ok(files.has(f), f);
});

test('runs when installed inside a project that uses ES modules', (t) => {
  const dir = project(t, { 'package.json': '{"type":"module"}', 'a.sql': 'DELETE FROM a' });
  const copy = path.join(dir, path.basename(script));
  fs.copyFileSync(script, copy);
  const r = spawnSync(process.execPath, [copy, dir], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.match(r.stdout, /a\.sql: 1 sql-delete/);
});
