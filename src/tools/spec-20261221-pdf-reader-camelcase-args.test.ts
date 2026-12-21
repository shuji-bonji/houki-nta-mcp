/**
 * 差分 specs/changes/20261221-pdf-reader-camelcase-args/（PR #170）の受入テスト。
 *
 * - nta_inspect_pdf_meta: SPEC-NTA-INSPECT-PDF-META-009・012・014（MODIFIED）
 *
 * `next_actions[].example` の引数名を pdf-reader-mcp 0.39.0 以降のもの（camelCase）にする。
 * pdf-reader-mcp は 0.41.0 から、0.38.0 までの名前を 1 つでも含む呼び出しを
 * `INVALID_ARGUMENT`（`detail.reason: "RENAMED_ARGUMENT"`）で断る。
 *
 * 期待値は差分の spec.md の本文・表・「例:」と、proposal.md の「実装の変更」から決めている。
 * 国税庁サイトには接続しない（PDF の取得は `fetchImpl` で差し替える）。
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initSchema } from '../db/schema.js';
import { renderAttachedPdfsMarkdown } from '../services/pdf-meta.js';
import { ntaInspectPdfMetaTool } from './definitions.js';
import { handleNtaInspectPdfMeta } from './handlers.js';

/* -------------------------------------------------------------------------- */
/* 準備                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * pdf-reader-mcp 0.39.0 で camelCase に変えた 15 個の引数名（0.38.0 までの名前 → 新しい名前）。
 * 出典: @shuji-bonji/pdf-reader-mcp 0.46.0 の dist/tools/legacy-arguments.js の
 * `LEGACY_ARGUMENT_NAMES`（2026-12-21 JST に npm pack で確かめた）と、0.39.0 の CHANGELOG。
 */
const LEGACY_ARGUMENT_NAMES: Readonly<Record<string, string>> = {
  file_path: 'filePath',
  file_path_1: 'filePath1',
  file_path_2: 'filePath2',
  response_format: 'responseFormat',
  split_columns: 'splitColumns',
  compact_whitespace: 'compactWhitespace',
  context_chars: 'contextChars',
  max_results: 'maxResults',
  max_width: 'maxWidth',
  max_height: 'maxHeight',
  max_outline_items: 'maxOutlineItems',
  outline_start: 'outlineStart',
  include_xmp: 'includeXmp',
  include_bbox: 'includeBbox',
  object_numbers: 'objectNumbers',
};
const LEGACY_NAMES = Object.keys(LEGACY_ARGUMENT_NAMES);

type InspectResult = {
  attachedPdfs: Array<{ kind: string; url: string; read_strategy: string }>;
  saved?: Array<{ url: string; path: string | null; error?: string }>;
  next_actions?: Array<{ action: string; reason: string; example?: Record<string, unknown> }>;
};

type PdfRow = { title: string; url: string; kind?: string };

let dir: string;
let dbPath: string;
let filesDir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'spec-20261221-camelcase-'));
  dbPath = join(dir, 'cache.db');
  filesDir = join(dir, 'files');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function seedDoc(docId: string, pdfs: PdfRow[]): void {
  const db = new Database(dbPath);
  initSchema(db);
  db.prepare(
    `INSERT INTO document(doc_type, doc_id, taxonomy, title, source_url, fetched_at, full_text, attached_pdfs_json, content_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'kaisei',
    docId,
    'shohi',
    'インボイス改正',
    'https://x/index.htm',
    '2026-12-21T00:00:00Z',
    '本文',
    JSON.stringify(pdfs),
    'h1'
  );
  db.close();
}

/** missing.pdf だけ 404、ほかは PDF を返す */
function pdfFetch(): typeof fetch {
  return vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith('missing.pdf')) return new Response('not found', { status: 404 });
    return new Response(Buffer.from('%PDF-1.7\n%test\n'), {
      status: 200,
      headers: { 'Content-Type': 'application/pdf' },
    });
  }) as unknown as typeof fetch;
}

/** pdf-reader-mcp に渡す 1 件（action が pdf-reader-mcp: で始まるもの）の example のキーに古い名前が無いこと */
function expectNoLegacyKeys(r: InspectResult): void {
  const readerActions = (r.next_actions ?? []).filter((a) =>
    a.action.startsWith('pdf-reader-mcp:')
  );
  expect(readerActions.length).toBeGreaterThan(0);
  for (const a of r.next_actions ?? []) {
    const keys = Object.keys(a.example ?? {});
    for (const legacy of LEGACY_NAMES) {
      expect(keys, `${a.action} の example に ${legacy} がある`).not.toContain(legacy);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-INSPECT-PDF-META-009                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-INSPECT-PDF-META-009 保存していない PDF の next_actions の example は pdf-reader-mcp 0.39.0 以降の引数名', () => {
  it('仕様の例: 新旧対照表と別紙1 を save 無しで呼ぶと、1 件目の example は { url, splitColumns: 2 }', async () => {
    seedDoc('cc-009-a', [
      { title: '新旧対照表', url: 'https://x/a.pdf', kind: 'comparison' },
      { title: '別紙1 計算明細書', url: 'https://x/b.pdf', kind: 'attachment' },
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-009-a' },
      { dbPath }
    )) as InspectResult;

    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:read_url', { url: 'https://x/a.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/b.pdf' }],
      ['read_pdf', { url: 'https://x/a.pdf' }],
    ]);
    expect(r.next_actions?.[0].example).not.toHaveProperty('split_columns');
    expect(r.saved).toBeUndefined();
  });

  it('read_strategy ごとの表のとおり（comparison / attachment / text / sample）で、どの example にも古い名前が無い', async () => {
    seedDoc('cc-009-b', [
      { title: '新旧対照表', url: 'https://x/c.pdf', kind: 'comparison' },
      { title: '別紙1 計算明細書', url: 'https://x/a.pdf', kind: 'attachment' },
      { title: '参考資料', url: 'https://x/r.pdf', kind: 'related' },
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-009-b' },
      { dbPath }
    )) as InspectResult;

    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:read_url', { url: 'https://x/c.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/a.pdf' }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/r.pdf' }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/u.pdf', pages: '1' }],
      ['read_pdf', { url: 'https://x/c.pdf' }],
    ]);
    expectNoLegacyKeys(r);
  });

  it('保存に失敗した新旧対照表も、URL の経路の { url, splitColumns: 2 } になる', async () => {
    seedDoc('cc-009-c', [
      { title: '新旧対照表', url: 'https://x/missing.pdf', kind: 'comparison' },
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-009-c', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    expect(r.saved?.[0].path).toBeNull();
    expect(r.next_actions?.[0]).toMatchObject({
      action: 'pdf-reader-mcp:read_url',
      example: { url: 'https://x/missing.pdf', splitColumns: 2 },
    });
    expectNoLegacyKeys(r);
  });
});

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-INSPECT-PDF-META-012                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-INSPECT-PDF-META-012 保存した PDF の next_actions は filePath を渡す形にする', () => {
  it('仕様の例: comparison・related・unknown（取得に失敗）を save: true で呼ぶ', async () => {
    seedDoc('cc-012-a', [
      { title: '新旧対照表', url: 'https://x/a.pdf', kind: 'comparison' },
      { title: '参考資料', url: 'https://x/r.pdf', kind: 'related' },
      { title: '壊れたリンク', url: 'https://x/missing.pdf', kind: 'unknown' },
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-012-a', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    const comparison = r.saved?.find((s) => s.url === 'https://x/a.pdf');
    const related = r.saved?.find((s) => s.url === 'https://x/r.pdf');
    expect(comparison?.path).toBe(resolve(filesDir, 'kaisei', 'cc-012-a', 'a.pdf'));
    expect(related?.path).toBe(resolve(filesDir, 'kaisei', 'cc-012-a', 'r.pdf'));

    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:extract_tables', { filePath: comparison?.path }],
      ['pdf-reader-mcp:read_text', { filePath: related?.path }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/missing.pdf', pages: '1' }],
      ['read_pdf', { url: 'https://x/a.pdf', path: comparison?.path }],
    ]);
    expectNoLegacyKeys(r);
  });

  it('汎用の read_pdf の example は { url, path } のまま（path は saved[].path の項目名で、filePath にしない）', async () => {
    seedDoc('cc-012-b', [{ title: '参考資料', url: 'https://x/r.pdf', kind: 'related' }]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-012-b', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    const last = r.next_actions?.at(-1);
    expect(last?.action).toBe('read_pdf');
    expect(Object.keys(last?.example ?? {}).sort()).toEqual(['path', 'url']);
    expect(last?.example?.path).toBe(r.saved?.[0].path);
  });
});

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-INSPECT-PDF-META-014                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-INSPECT-PDF-META-014 保存した unknown の PDF の next_actions は summarize に filePath を渡す', () => {
  it('仕様の例: unknown の PDF 1 件だけを save: true で呼ぶと、next_actions[0] は summarize と { filePath }', async () => {
    seedDoc('cc-014-a', [{ title: '資料X', url: 'https://x/unk.pdf', kind: 'unknown' }]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-014-a', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    const path = r.saved?.[0].path;
    expect(path).toBe(resolve(filesDir, 'kaisei', 'cc-014-a', 'unk.pdf'));
    expect(r.next_actions?.[0]).toMatchObject({
      action: 'pdf-reader-mcp:summarize',
      example: { filePath: path },
    });
    expect(Object.keys(r.next_actions?.[0].example ?? {})).toEqual(['filePath']);
    expectNoLegacyKeys(r);
  });
});

/* -------------------------------------------------------------------------- */
/* 案内の文（proposal.md の「実装の変更」。仕様 ID の外の文を、例と同じ名前にそろえる）  */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-INSPECT-PDF-META-009 SPEC-NTA-INSPECT-PDF-META-012 SPEC-NTA-INSPECT-PDF-META-014 案内の文も pdf-reader-mcp 0.39.0 以降の引数名で書く', () => {
  const legacyPattern = /\b(?:file_path|split_columns)\b/;

  it('next_actions[].reason に file_path・split_columns が無い（保存した場合と保存していない場合）', async () => {
    seedDoc('cc-reason', [
      { title: '新旧対照表', url: 'https://x/a.pdf', kind: 'comparison' },
      { title: '参考資料', url: 'https://x/r.pdf', kind: 'related' },
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
    ]);
    const unsaved = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-reason' },
      { dbPath }
    )) as InspectResult;
    const saved = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'cc-reason', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    for (const a of [...(unsaved.next_actions ?? []), ...(saved.next_actions ?? [])]) {
      expect(a.reason, a.action).not.toMatch(legacyPattern);
    }
    // 新旧対照表の 2 列の指定は新しい名前で書く
    expect(unsaved.next_actions?.[0].reason).toContain('splitColumns: 2');
  });

  it('nta_get_* の Markdown の「添付 PDF」節の先頭の案内は splitColumns: 2 と書く', () => {
    const md = renderAttachedPdfsMarkdown([
      { title: '新旧対照表', url: 'https://x/a.pdf', kind: 'comparison' },
    ]).join('\n');
    expect(md).toContain('splitColumns: 2');
    expect(md).not.toMatch(legacyPattern);
  });

  it('tools/list の nta_inspect_pdf_meta の description は filePath と書き、summarize も挙げる', () => {
    const description = ntaInspectPdfMetaTool.description;
    expect(description).toContain('filePath');
    expect(description).toContain('summarize');
    expect(description).not.toMatch(legacyPattern);
  });
});
