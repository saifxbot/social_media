#!/usr/bin/env node
/**
 * Amanah Branch Guard — repository scanner
 *
 * Reads every file of ONE commit straight from git (no checkout, nothing is
 * executed) and looks for the PolinRider / "developer machine infector"
 * signatures that hit this repo in 2026, plus a few generic red flags.
 *
 * Usage:
 *   node scripts/ci-guard.mjs scan [--ref <commit>] [--base <commit>] [--json <file>] [--skip rule,rule]
 *
 *   --ref   commit to scan (default: HEAD)
 *   --base  last known-clean commit; enables "what changed since" checks
 *   --json  also write the findings as JSON to this file
 *   --skip  report these rules as warnings only (used by the pre-push hook
 *           for "gitignore", because older feature branches lack the newer
 *           .gitignore lines; dev/main are always checked strictly)
 *
 * Exit codes: 0 = clean, 1 = critical findings, 2 = scanner error.
 *
 * It is run by .github/workflows/branch-guard.yml. You can also run it
 * locally on any branch without checking that branch out, e.g.
 *   node scripts/ci-guard.mjs scan --ref origin/main
 *
 * NOTE: indicator strings below are assembled from pieces on purpose, so this
 * file never matches its own rules.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// ───────────────────────────── settings ─────────────────────────────

const SKIP_DIRS = ['node_modules/', '.next/', 'dist/', 'build/', 'coverage/', '.git/'];
const MAX_BLOB_BYTES = 8 * 1024 * 1024; // larger files are only checked by name/type

const CODE_EXT = new Set([
  '.js', '.cjs', '.mjs', '.jsx', '.ts', '.tsx', '.mts', '.cts', '.json',
  '.php', '.py', '.sh', '.bash', '.zsh', '.ps1', '.bat', '.cmd', '.vbs',
  '.vue', '.svelte', '.html', '.htm', '.yml', '.yaml',
]);
const FONT_EXT = new Set(['.woff', '.woff2', '.ttf', '.otf', '.eot']);
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.avif']);
const WINDOWS_SCRIPT_EXT = new Set(['.bat', '.cmd', '.vbs', '.ps1']);

// Files whose changes must be approved through "maintenance mode",
// because changing them changes the guard or the deploy pipeline itself.
const PROTECTED_PATHS = [/^\.github\/workflows\//, /^scripts\/ci-guard\.mjs$/, /^scripts\/update\.sh$/];

// Known dropper / propagation artifacts (PolinRider reports).
const DROPPER_NAMES = new Set([
  ['temp', 'auto', 'push.bat'].join('_'),
  ['temp', 'interactive', 'push.bat'].join('_'),
  'config' + '.bat',
  ['branch', 'structure.json'].join('_'),
]);

const j = (...p) => p.join('');
const IOC_STRINGS = [
  j('_$', '_1e42'),
  j('0xa322E5f3D311D3080e6f0121063e', '9aDC2490Ef1a'), // EtherHiding dead-drop sender
  j('BjVeAjPrSKFiingBn4vZvghsGj9KCE8', 'AJVtbc9S8o8SC'), // ForceMemo Solana wallet
  j('6YGcuyFRJKZtcaYCCFba9fScNUvPkGX', 'odXE1mJiSzqDJ'), // npm wave Solana wallet
  j('193.247', '.144.38'), j('166.88', '.73.46'), j('166.88', '.134.62'), j('23.27', '.13.135'),
  j('eth', '.blockscout'),
];
// PolinRider infection IDs, built from parts so no marker appears in this file as plain
// text (otherwise scan-malware.mjs and other scanners would flag this file itself).
const PR_IDS = [['9', '1427'], ['9', '847', '1'], ['9', '1559'], ['9', '8672'], ['9', '8763']].map((p) => p.join('-'));
const IOC_REGEXES = [
  // Only real assignments count, so documentation/scanner text that merely names them does not.
  { re: new RegExp(j('global\\s*\\[\\s*[\'"`]', '[!$]', '[\'"`]\\s*\\]\\s*=(?!=)')), what: 'Node global hijack (assigns the "!" or "$" global)' },
  { re: new RegExp(j('=\\s*[\'"`]A?(?:', PR_IDS.join('|'), ')[\'"`]')), what: 'PolinRider infection-ID marker' },
  { re: new RegExp(j('\\bglobal\\.\\w{1,3}\\s*=\\s*', 'require\\b')), what: 'Node require hijack (stores require on a global)' },
  { re: new RegExp(j('\\bsf', 'L\\(')), what: 'PolinRider decoder call' },
];
const OBFUSCATION_REGEXES = [
  { re: new RegExp(j('while\\s*\\(\\s*!!\\s*\\[\\s*\\]\\s*\\)\\s*\\{\\s*', 'try\\s*\\{')), what: 'javascript-obfuscator string-array rotation loop' },
  { re: new RegExp(j('(?:\\\\x[0-9a-fA-F]{2}){40,}')), what: 'long run of \\x hex escapes' },
];
const HEX_IDENT = new RegExp(j('\\b_0', 'x[0-9a-f]{4,6}\\b'), 'g');
const PRIVATE_KEY = new RegExp(j('-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?', 'PRIVATE KEY-----'));

// Code hidden off-screen: something visible, then a long blank gap, then a long tail.
const HIDDEN_AFTER_GAP = /\S[ \t]{40,}(\S[^\n]{150,})/;
// Or a line that starts with a huge indent and then a long tail.
const HIDDEN_AFTER_INDENT = /^[ \t]{200,}(\S[^\n]{150,})/;

// package.json script red flags
const SCRIPT_FLAGS = [
  { re: /\bapi\.js\b/, what: 'runs api.js (PolinRider loader)' },
  { re: /\bnode\s+(?:-\S+\s+)*["']?[^\s"'&|;]+\.(?:ttf|otf|woff2?|eot|svg|png|jpe?g|gif|ico|webp|css|md|txt|map)\b/i, what: 'runs a non-JS file (font/image/text) with node' },
  { re: /\b(?:curl|wget)\b[^|]*\|\s*(?:ba|z)?sh\b/, what: 'downloads and pipes a script into a shell' },
  { re: /\bnode\s+-e\b.*(?:atob|base64|Buffer\.from)/, what: 'decodes and runs inline code' },
];
const LIFECYCLE_SCRIPTS = new Set(['preinstall', 'install', 'postinstall', 'prepare', 'prepublish', 'predev', 'prestart', 'prebuild', 'pretest']);

// ───────────────────────────── helpers ─────────────────────────────

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { out[key] = next; i++; } else out[key] = true;
    } else out._.push(a);
  }
  return out;
}

function git(args, opts = {}) {
  const r = spawnSync('git', args, { maxBuffer: 1024 * 1024 * 1024, ...opts });
  if (r.status !== 0) {
    const err = (r.stderr || '').toString().trim();
    throw new Error(`git ${args.join(' ')} failed: ${err}`);
  }
  return r.stdout;
}

function resolveCommit(ref) {
  return git(['rev-parse', '--verify', `${ref}^{commit}`]).toString().trim();
}

function listTree(commit) {
  const raw = git(['ls-tree', '-r', '-z', '-l', '--full-tree', commit]).toString('utf8');
  const entries = [];
  for (const rec of raw.split('\0')) {
    if (!rec) continue;
    const tab = rec.indexOf('\t');
    const [mode, type, sha, size] = rec.slice(0, tab).split(/\s+/);
    const p = rec.slice(tab + 1);
    if (type !== 'blob') continue; // submodules etc.
    if (SKIP_DIRS.some((d) => p.startsWith(d) || p.includes('/' + d))) continue;
    entries.push({ mode, sha, size: size === '-' ? 0 : Number(size), path: p });
  }
  return entries;
}

function readBlobs(shas) {
  const unique = [...new Set(shas)];
  const map = new Map();
  if (!unique.length) return map;
  const out = git(['cat-file', '--batch'], { input: unique.join('\n') + '\n' });
  let pos = 0;
  while (pos < out.length) {
    const nl = out.indexOf(0x0a, pos);
    if (nl < 0) break;
    const header = out.slice(pos, nl).toString('utf8');
    const [sha, type, sizeStr] = header.split(' ');
    if (type === 'missing') { pos = nl + 1; continue; }
    const size = Number(sizeStr);
    map.set(sha, out.subarray(nl + 1, nl + 1 + size));
    pos = nl + 1 + size + 1;
  }
  return map;
}

const ext = (p) => path.extname(p).toLowerCase();
const base = (p) => path.basename(p);

function looksLikeScriptText(buf) {
  let s = buf.subarray(0, 200).toString('utf8').replace(/^﻿/, '').trimStart();
  return /^(?:\(\s*function|!function|function\s*\(|var\s|let\s|const\s|global\s*\[|eval\s*\(|require\s*\(|import\s|module\.exports|\(\s*\(\s*\)\s*=>)/.test(s);
}

function fontMagicOk(p, buf) {
  if (buf.length < 4) return false;
  const m4 = buf.subarray(0, 4).toString('latin1');
  switch (ext(p)) {
    case '.woff2': return m4 === 'wOF2';
    case '.woff': return m4 === 'wOFF';
    case '.ttf':
    case '.otf': return m4 === '\x00\x01\x00\x00' || m4 === 'OTTO' || m4 === 'true' || m4 === 'ttcf';
    case '.eot': return buf.length > 35 && buf[34] === 0x4c && buf[35] === 0x50; // "LP" magic at offset 34
    default: return true;
  }
}

function lineNumberAt(text, index) {
  let n = 1;
  for (let i = 0; i < index; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

// ───────────────────────────── scan ─────────────────────────────

function scan(commit, baseCommit, skip = new Set()) {
  const critical = [];
  const warnings = [];
  const protectedChanges = [];
  // Rules listed in --skip are reported as warnings instead of critical findings.
  const add = (list, rule, file, detail, line) =>
    list === critical && skip.has(rule)
      ? warnings.push({ rule, file, line, detail, skipped: true })
      : list.push({ rule, file, line, detail });

  const entries = listTree(commit);
  const toRead = entries.filter((e) => e.size <= MAX_BLOB_BYTES && (CODE_EXT.has(ext(e.path)) || base(e.path) === 'init' || FONT_EXT.has(ext(e.path)) || IMAGE_EXT.has(ext(e.path)) || base(e.path) === '.gitignore' || e.path.startsWith('.vscode/') || e.path.includes('/.vscode/')));
  const blobs = readBlobs(toRead.map((e) => e.sha));

  for (const e of entries) {
    const p = e.path;
    const x = ext(p);
    const name = base(p);

    // 1. Editor auto-run tasks (PolinRider runs its loader on "folderOpen")
    if (/(^|\/)\.vscode\/tasks\.json$/.test(p)) {
      const txt = (blobs.get(e.sha) || Buffer.alloc(0)).toString('utf8');
      add(critical, 'editor-autorun', p, /folderOpen/.test(txt)
        ? 'VS Code task set to run automatically when the folder is opened'
        : 'committed VS Code tasks file (.vscode/ must not be committed)');
      continue;
    }
    if (/(^|\/)\.vscode\/settings\.json$/.test(p)) {
      const txt = (blobs.get(e.sha) || Buffer.alloc(0)).toString('utf8');
      if (/allowAutomaticTasks/.test(txt)) add(critical, 'editor-autorun', p, 'enables automatic VS Code tasks');
      else add(warnings, 'vscode-committed', p, '.vscode/ files should not be committed');
      continue;
    }
    if (/(^|\/)\.vscode\//.test(p)) { add(warnings, 'vscode-committed', p, '.vscode/ files should not be committed'); continue; }

    // 2. Dropper / propagation artifacts and Windows scripts
    if (DROPPER_NAMES.has(name)) { add(critical, 'dropper-file', p, 'known malware propagation artifact'); continue; }
    if (WINDOWS_SCRIPT_EXT.has(x)) add(warnings, 'windows-script', p, 'Windows script file in the repo — make sure it is expected');

    // 3. Committed secrets
    if ((name === '.env' || name.startsWith('.env.')) && !/\.(example|sample|template)$/.test(name)) {
      add(critical, 'secret-file', p, 'environment file with secrets is committed');
      continue;
    }

    const buf = blobs.get(e.sha);
    if (!buf) {
      if (CODE_EXT.has(x) && e.size > MAX_BLOB_BYTES) add(warnings, 'large-code-file', p, `code file of ${(e.size / 1048576).toFixed(1)} MB was not content-scanned`);
      continue;
    }

    // 4. Fonts / images that are really scripts
    if (FONT_EXT.has(x)) {
      if (looksLikeScriptText(buf)) add(critical, 'disguised-script', p, 'JavaScript disguised as a font file');
      else if (!fontMagicOk(p, buf)) add(critical, 'disguised-binary', p, `not a valid ${x} font (wrong file signature)`);
      continue;
    }
    if (IMAGE_EXT.has(x)) {
      if (looksLikeScriptText(buf)) add(critical, 'disguised-script', p, 'JavaScript disguised as an image file');
      continue;
    }

    // 5. .gitignore must keep secrets and editor folders out
    if (p === '.gitignore') {
      const lines = buf.toString('utf8').split(/\r?\n/).map((l) => l.trim());
      if (!lines.some((l) => /^\/?\.vscode\/?\*?$/.test(l))) add(critical, 'gitignore', p, '.vscode/ is no longer ignored');
      if (!lines.some((l) => /^\/?\.env\*?$/.test(l))) add(critical, 'gitignore', p, '.env files are no longer ignored');
      continue;
    }

    if (!CODE_EXT.has(x) && name !== 'init') continue;
    const text = buf.toString('utf8');

    // 6. Known indicators of compromise
    for (const s of IOC_STRINGS) {
      const i = text.indexOf(s);
      if (i >= 0) add(critical, 'known-indicator', p, 'contains a published PolinRider/GlassWorm indicator', lineNumberAt(text, i));
    }
    for (const { re, what } of IOC_REGEXES) {
      const m = re.exec(text);
      if (m) add(critical, 'known-indicator', p, what, lineNumberAt(text, m.index));
    }

    // 7. Code hidden after a long blank gap (invisible in editors)
    let m = HIDDEN_AFTER_GAP.exec(text) || HIDDEN_AFTER_INDENT.exec(text);
    if (m) add(critical, 'hidden-code', p, `code hidden after a long run of spaces: "${m[1].slice(0, 60)}…"`, lineNumberAt(text, m.index));

    // 8. Obfuscated code
    for (const { re, what } of OBFUSCATION_REGEXES) {
      const mm = re.exec(text);
      if (mm) add(critical, 'obfuscated-code', p, what, lineNumberAt(text, mm.index));
    }
    const hexIds = text.match(HEX_IDENT);
    if (hexIds && hexIds.length >= 10) add(critical, 'obfuscated-code', p, `${hexIds.length} obfuscator-style identifiers (_0x…)`);

    // 9. Private keys
    const pk = PRIVATE_KEY.exec(text);
    if (pk) add(critical, 'secret-file', p, 'contains a private key', lineNumberAt(text, pk.index));

    // 10. package.json scripts
    if (name === 'package.json') {
      let pkg;
      try { pkg = JSON.parse(text); } catch { add(warnings, 'package-json', p, 'could not parse package.json'); }
      const scripts = (pkg && pkg.scripts) || {};
      for (const [k, v] of Object.entries(scripts)) {
        for (const { re, what } of SCRIPT_FLAGS) if (re.test(String(v))) add(critical, 'package-script', p, `script "${k}" ${what}: ${String(v).slice(0, 120)}`);
      }
    }
  }

  // ── "what changed since the last clean commit" checks ──
  let changedFiles = [];
  if (baseCommit) {
    const diff = git(['diff', '--name-status', '-z', '--no-renames', baseCommit, commit]).toString('utf8').split('\0').filter(Boolean);
    for (let i = 0; i + 1 < diff.length; i += 2) changedFiles.push({ status: diff[i], path: diff[i + 1] });
    for (const c of changedFiles) {
      if (c.status === 'A' && WINDOWS_SCRIPT_EXT.has(ext(c.path))) add(critical, 'windows-script', c.path, 'new Windows script added (PolinRider spreads through .bat files)');
      if (PROTECTED_PATHS.some((re) => re.test(c.path))) protectedChanges.push({ rule: 'protected-file', file: c.path, detail: `guard/deploy file ${c.status === 'D' ? 'deleted' : 'changed'}` });
      if (/(^|\/)package\.json$/.test(c.path) && !c.path.includes('node_modules/') && c.status !== 'D') {
        const before = safeJson(baseCommit, c.path), after = safeJson(commit, c.path);
        const a = (before && before.scripts) || {}, b = (after && after.scripts) || {};
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (a[k] !== b[k] && LIFECYCLE_SCRIPTS.has(k)) add(warnings, 'lifecycle-script-changed', c.path, `"${k}" changed: ${a[k] ?? '(none)'} → ${b[k] ?? '(removed)'}`);
        }
      }
      if (/(^|\/)[^/]*\.config\.(?:js|cjs|mjs|ts)$/.test(c.path)) add(warnings, 'config-changed', c.path, 'build/tool config changed — review it');
    }
  }

  return { critical, warnings, protectedChanges, filesScanned: entries.length, changedFiles: changedFiles.length };
}

function safeJson(commit, p) {
  try { return JSON.parse(git(['show', `${commit}:${p}`]).toString('utf8')); } catch { return null; }
}

// ───────────────────────────── main ─────────────────────────────

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'scan';
  if (cmd !== 'scan') { console.error('usage: ci-guard.mjs scan [--ref X] [--base Y] [--json file]'); process.exit(2); }

  let commit, baseCommit = null;
  try {
    commit = resolveCommit(args.ref || 'HEAD');
    if (args.base) baseCommit = resolveCommit(args.base);
  } catch (e) { console.error(String(e.message || e)); process.exit(2); }

  const skip = new Set(typeof args.skip === 'string' ? args.skip.split(',').map((s) => s.trim()).filter(Boolean) : []);
  let result;
  try { result = scan(commit, baseCommit, skip); } catch (e) { console.error('Scanner error:', e.message || e); process.exit(2); }

  const report = { commit, base: baseCommit, ...result };
  if (args.json) fs.writeFileSync(args.json, JSON.stringify(report, null, 2));

  const short = commit.slice(0, 10);
  console.log(`Amanah Branch Guard — scanned ${result.filesScanned} files at ${short}${baseCommit ? ` (compared with clean ${baseCommit.slice(0, 10)}, ${result.changedFiles} files changed)` : ''}`);
  const show = (title, list) => {
    if (!list.length) return;
    console.log(`\n${title} (${list.length}):`);
    for (const f of list.slice(0, 60)) console.log(`  - [${f.rule}] ${f.file}${f.line ? `:${f.line}` : ''} — ${f.detail}`);
    if (list.length > 60) console.log(`  … and ${list.length - 60} more`);
  };
  show('CRITICAL', result.critical);
  show('Protected files changed', result.protectedChanges);
  show('Warnings', result.warnings);
  if (!result.critical.length) console.log('\nNo critical findings.');
  process.exit(result.critical.length ? 1 : 0);
}

main();
