#!/usr/bin/env node
/**
 * package.json の版を server.json（MCP レジストリ）と .claude-plugin/plugin.json（Claude Code の plugin）に写す。
 *
 * - `npm version <minor|patch|…>` の `version` スクリプトから呼ぶ。npm が package.json の版を上げた後、
 *   コミットとタグを作る前に動くので、ここで書き換えて `git add` したファイルは同じコミットに入る
 * - `--check` を付けると書き換えず、版が package.json と違うファイルがあれば一覧を出して終了コード 1 で終わる（CI 用）
 *
 * 書き換えるのは "version" の値だけで、ほかの書式（配列を 1 行に書いている箇所など）はそのまま残す。
 */

import { readFileSync, writeFileSync } from 'node:fs';

const check = process.argv.includes('--check');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

/** 版を持つファイルと、その中の版の場所（JSON を読んだ値を返す関数） */
const TARGETS = [
  {
    path: 'server.json',
    versions: (j) => [j.version, ...(j.packages ?? []).map((p) => p.version)],
  },
  {
    path: '.claude-plugin/plugin.json',
    versions: (j) => [j.version],
  },
];

const mismatched = [];
for (const { path, versions } of TARGETS) {
  const text = readFileSync(path, 'utf8');
  const found = versions(JSON.parse(text));
  if (found.every((v) => v === version)) continue;
  if (check) {
    mismatched.push(`${path}: ${found.join(', ')}`);
    continue;
  }
  const updated = text.replace(/("version"\s*:\s*")[^"]*(")/g, `$1${version}$2`);
  // 書き換えた結果を読み直し、版の場所がすべて package.json の版になったことを確かめる
  const after = versions(JSON.parse(updated));
  if (!after.every((v) => v === version)) {
    console.error(`[sync-version] ${path} の版を ${version} にできませんでした（${after.join(', ')}）`);
    process.exit(1);
  }
  writeFileSync(path, updated);
  console.error(`[sync-version] ${path}: ${found.join(', ')} → ${version}`);
}

if (mismatched.length > 0) {
  console.error(`[sync-version] package.json の版 ${version} と違うファイルがあります:`);
  for (const m of mismatched) console.error(`  ${m}`);
  console.error('[sync-version] `node scripts/sync-version.mjs` で揃えてください');
  process.exit(1);
}
if (check) console.error(`[sync-version] OK: ${TARGETS.map((t) => t.path).join('、')} は ${version}`);
