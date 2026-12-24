#!/usr/bin/env node
'use strict';
// Lists the places in a folder that may delete in bulk or read a filter. Only reads: it runs
// nothing, writes nothing and opens no connection. It prints file, line and rule, never the code
// itself, so that a secret on a matching line cannot reach the output.

const fs = require('node:fs');
const path = require('node:path');

// The extension is .cjs because the skill is often installed inside a project whose package.json says
// "type": "module", where Node.js would refuse to run this file as .js.
const MAX_BYTES = 1024 * 1024;

const SKIP_DIRS = new Set([
  'node_modules', 'bower_components', 'vendor', '.git', '.hg', '.svn', 'dist', 'build', 'out',
  'target', 'coverage', '.next', '.nuxt', '.svelte-kit', '.turbo', '.cache', '.terraform',
  '.venv', 'venv', '__pycache__', '.gradle', '.idea',
]);
const SKIP_EXT = /\.(png|jpe?g|gif|webp|ico|svg|pdf|zip|gz|tgz|bz2|xz|7z|jar|war|class|o|so|dll|dylib|exe|wasm|woff2?|ttf|eot|mp[34]|mov|sqlite3?|db|map|lock|md|mdx|rst|txt|csv|tfstate|backup)$|\.min\.(js|css)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|go\.sum)$/i;
// Files that usually hold secrets are named in the output but never opened.
const SECRET_FILE = /^(\.env(\..+)?|.+\.(env|pem|key|p12|pfx|jks|tfvars)|id_(rsa|dsa|ecdsa|ed25519)|credentials(\.json)?|\.npmrc|\.netrc|\.pgpass)$/i;
const SECRET_EXCEPTION = /\.(example|sample|template|dist)$/i;

const DELETES = [
  ['sql-delete', /\bdelete\s+from\b|\btruncate\s+(table\s+)?["'`\w]/i],
  // SET may be on the next line; `UPDATE x` alone at the end of a line is enough.
  ['sql-update', /\bupdate\s+(only\s+)?["'`\w.[\]]+(\s+(as\s+)?\w+)?\s+set\b|["'`]\s*update\s+[\w.]+\s*$|^\s*update\s+[\w."]+\s*$/i],
  ['orm-bulk', /\b(delete_?many|update_?many|find_?and_?delete|bulk_?(delete|destroy|write|update)|delete_?all|destroy_?all|destroy_?by|delete_?by|update_?all|remove_?all|delete_?by_?query|batch_?(delete|write_?item)|delete_?(objects|blobs|files|collection)|execute_?delete|force_?delete|soft_?delete|truncate|flush_?(all|db)|delete_range)\w*\s*[(<!]/i],
  ['delete-call', /(\.|->|::|\?\.)(delete|destroy|remove|del|unlink|purge|drop|rm|rmSync|rmtree|deleteOne|RemoveAll|Delete|Remove|Unscoped)\s*[(<]/],
  ['named-delete', /\b(purge|clean_?up|prune|retire|expire|revoke|withdraw|deactivate|disable|deprovision|wipe|evict)[a-z_]*\s*\(/i],
  ['http-delete', /\bmethod\s*[:=]\s*["'`]DELETE["'`]|MethodDelete\b|-X\s*["']?DELETE\b|--request[ =]["']?DELETE\b|\b(new_?request|request)\w*\(.*["'`]DELETE["'`]/i],
  ['shell-delete', /(^|[\s;&|(`"'])(sudo\s+)?rm\s+(-[a-z-]+\s+)*["']?[-$./\w~*]|\bfind\b.*\s-delete\b|\brsync\b.*--del|\bxargs\b.*\brm\b|\bshred\s|\bgit\s+clean\b/i],
  ['cloud-delete', /\baws\s.*\b(rm|rb|delete[\w-]*|terminate[\w-]*|deregister[\w-]*|--delete)(\s|$)|\bgsutil\b.*\b(rm|rb|rsync)\b|\bgcloud\b.*\b(rm|delete)\b|\baz\s.*\b(delete[\w-]*|purge)\b|\bs3cmd\b.*\bdel\b|\brclone\s+(delete|purge|sync)\b/i],
  ['cluster-delete', /\bkubectl\b.*\b(delete|--prune|drain)\b|\bhelm\s+(uninstall|delete)\b|\bterraform\b.*\bdestroy\b|\bterraform\b.*-auto-approve|\bdocker\b.*\b(prune|rm|rmi)\b/i],
  ['lifecycle-rule', /\b(expiration_?(in)?_?days|expire_?after_?seconds|lifecycle_?(rule|configuration)|noncurrent_?version_?expiration)\b/i],
];

const FILTERS = [
  ['request-parameter', /\bQuery\(\)\s*(\.\s*(Get|Has)\s*\(|\[)|searchParams\s*\.\s*(get|has)\s*\(|\breq(uest)?\s*\.\s*(query|args|GET|query_params|QueryString)\b|\bparams\s*\[|\bctx\.(query|Query|DefaultQuery)\b|\bc\.(Query|DefaultQuery|QueryParam)\s*\(|\$_(GET|REQUEST)\b|\$request->(query|input|get)\s*\(|@(RequestParam|Query)\b/],
  ['optional-filter', /\bif\b.*(\.|->)\s*(where|and_?where|filter|eq|in|match)\s*\(|->when\s*\(|\bif\b.*\b(where|conditions?|clauses?|filters?|criteria)\b.*(\+=|\.push\(|\.append\(|=)/i],
  ['valueless-parameter', /["'`][^"'`\s]*\/[^"'`\s]*\?([\w.-]+=[^&"'`\s]*&)*[\w.-]+=?(&[^"'`\s]*)?["'`]/],
];

function firstRule(rules, line) {
  const hit = rules.find(([, re]) => re.test(line));
  return hit ? hit[0] : null;
}

function isThisSkill(dir) {
  return path.basename(dir) === 'cloudflare-empty-filter' && fs.existsSync(path.join(dir, 'SKILL.md'));
}

function inventory(rootArg) {
  const root = fs.realpathSync(rootArg);
  if (!fs.statSync(root).isDirectory()) throw new Error(`not a folder: ${rootArg}`);
  const out = {
    filesRead: 0, deletes: [], filters: [],
    skipped: { folders: [], links: [], secretFiles: [], tooLarge: [], unreadable: [], otherFiles: 0 },
  };
  const pending = [root];
  while (pending.length) {
    const dir = pending.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      out.skipped.unreadable.push(path.relative(root, dir));
      continue;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      // Links are never followed: they can lead outside the folder or loop.
      if (entry.isSymbolicLink()) { out.skipped.links.push(rel); continue; }
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name) || isThisSkill(full)) out.skipped.folders.push(rel);
        else pending.push(full);
        continue;
      }
      if (!entry.isFile() || SKIP_EXT.test(rel)) { out.skipped.otherFiles++; continue; }
      if (SECRET_FILE.test(entry.name) && !SECRET_EXCEPTION.test(entry.name)) {
        out.skipped.secretFiles.push(rel);
        continue;
      }
      let content;
      try {
        if (fs.statSync(full).size > MAX_BYTES) { out.skipped.tooLarge.push(rel); continue; }
        content = fs.readFileSync(full);
      } catch {
        out.skipped.unreadable.push(rel);
        continue;
      }
      if (content.includes(0)) { out.skipped.otherFiles++; continue; }
      out.filesRead++;
      content.toString('utf8').split(/\r?\n/).forEach((raw, i) => {
        const line = raw.slice(0, 2000); // keeps the patterns fast on generated code
        const del = firstRule(DELETES, line);
        if (del) out.deletes.push({ file: rel, line: i + 1, rule: del });
        const fil = firstRule(FILTERS, line);
        if (fil) out.filters.push({ file: rel, line: i + 1, rule: fil });
      });
    }
  }
  const order = (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line);
  out.deletes.sort(order);
  out.filters.sort(order);
  return out;
}

// A file name can hold line breaks or terminal codes. Escape them so it cannot forge output.
const safe = (name) => name.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

function format(result) {
  const group = (hits) => {
    const files = new Map();
    for (const h of hits) files.set(h.file, [...(files.get(h.file) || []), `${h.line} ${h.rule}`]);
    return [...files].map(([file, lines]) => `  ${safe(file)}: ${lines.join(', ')}`);
  };
  const s = result.skipped;
  const names = (label, list) => (list.length
    ? [`  ${label}: ${list.length} (${list.slice(0, 20).map(safe).join(', ')}${list.length > 20 ? ', ...' : ''})`] : []);
  return [
    `Files read: ${result.filesRead}`,
    '', `DELETES, places that may delete in bulk: ${result.deletes.length}`, ...group(result.deletes),
    '', `FILTERS, places that may read a filter: ${result.filters.length}`, ...group(result.filters),
    '', 'SKIPPED',
    ...names('Folders (dependencies, compiled code, this skill)', s.folders),
    ...names('Links, not followed', s.links),
    ...names('Files that may hold secrets, not opened', s.secretFiles),
    ...names('Files over 1 MB', s.tooLarge),
    ...names('Could not be read', s.unreadable),
    `  Binary, lock, documentation and data files: ${s.otherFiles}`,
    '', 'These are places to read, not problems. This list can miss some.',
  ].join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || args[0].startsWith('-')) {
    console.error('Usage: node inventory.cjs <folder>');
    process.exitCode = 2;
  } else {
    try {
      console.log(format(inventory(args[0])));
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exitCode = 2;
    }
  }
}

module.exports = { inventory, format };
