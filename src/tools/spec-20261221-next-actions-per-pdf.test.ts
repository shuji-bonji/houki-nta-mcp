/**
 * 差分 specs/changes/20261221-next-actions-per-pdf/（PR #174、Issue #172）の受入テスト。
 *
 * - nta_inspect_pdf_meta: SPEC-NTA-INSPECT-PDF-META-009（MODIFIED）
 *
 * `next_actions` に、`attachedPdfs` の PDF ごとに 1 件の pdf-reader-mcp の呼び出し例を置く
 * （0.28.1 までは `kind` ごとに先頭の PDF の 1 件だけだった）。順は `attachedPdfs` と同じ。
 * 件数の上限は設けない。最後の汎用の `read_pdf` は 1 件のままで、`example` は先頭の PDF。
 * PDF が 2 件以上あるときは、`read_pdf` の `reason` に、ほかの PDF も
 * `attachedPdfs[].url`（保存済みなら `saved[].path`）に差し替えて読むことを書く。
 *
 * 期待値は差分の spec.md の本文と「例:」、proposal.md の「変えた後の動き」「変わらない振る舞い」
 * 「実装の変更」から決めている。国税庁サイトには接続しない（PDF の取得は `fetchImpl` で差し替える）。
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { initSchema } from '../db/schema.js';
import { handleNtaInspectPdfMeta } from './handlers.js';

/* -------------------------------------------------------------------------- */
/* 準備                                                                        */
/* -------------------------------------------------------------------------- */

type InspectResult = {
  attachedPdfs: Array<{ title: string; kind: string; url: string; read_strategy: string }>;
  saved?: Array<{ url: string; path: string | null; error?: string }>;
  next_actions?: Array<{ action: string; reason: string; example?: Record<string, unknown> }>;
};

type PdfRow = { title: string; url: string; kind?: string };

let dir: string;
let dbPath: string;
let filesDir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'spec-20261221-per-pdf-'));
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
    '消費税法基本通達の一部改正',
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

/** pdf-reader-mcp に渡す分（action が pdf-reader-mcp: で始まるもの） */
function readerActions(r: InspectResult) {
  return (r.next_actions ?? []).filter((a) => a.action.startsWith('pdf-reader-mcp:'));
}

/** 改正通達 240401 の形: 別紙 1〜3 が 3 件とも comparison（SPEC-NTA-INSPECT-PDF-META-004） */
const THREE_COMPARISONS: PdfRow[] = [
  { title: '別紙1（PDF/221KB）', url: 'https://x/01.pdf', kind: 'comparison' },
  { title: '別紙2（PDF/449KB）', url: 'https://x/02.pdf', kind: 'comparison' },
  { title: '別紙3（PDF/120KB）', url: 'https://x/03.pdf', kind: 'comparison' },
];

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-INSPECT-PDF-META-009                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-INSPECT-PDF-META-009 next_actions は attachedPdfs の PDF ごとに 1 件と汎用の read_pdf 1 件', () => {
  it('仕様の例: 別紙1〜3（3 件とも comparison）を save 無しで呼ぶと、read_url 3 件と read_pdf の 4 件', async () => {
    seedDoc('pp-009-a', THREE_COMPARISONS);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-a' },
      { dbPath }
    )) as InspectResult;

    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:read_url', { url: 'https://x/01.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/02.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/03.pdf', splitColumns: 2 }],
      ['read_pdf', { url: 'https://x/01.pdf' }],
    ]);
    expect(r.saved).toBeUndefined();
  });

  it('仕様の例: 別紙1〜3 を save: true で呼び 3 件とも保存できると、extract_tables 3 件（filePath は saved[].path の順）と read_pdf の 4 件', async () => {
    seedDoc('pp-009-b', THREE_COMPARISONS);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-b', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    const pathOf = (url: string) => r.saved?.find((s) => s.url === url)?.path;
    const p1 = resolve(filesDir, 'kaisei', 'pp-009-b', '01.pdf');
    const p2 = resolve(filesDir, 'kaisei', 'pp-009-b', '02.pdf');
    const p3 = resolve(filesDir, 'kaisei', 'pp-009-b', '03.pdf');
    expect([
      pathOf('https://x/01.pdf'),
      pathOf('https://x/02.pdf'),
      pathOf('https://x/03.pdf'),
    ]).toEqual([p1, p2, p3]);

    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:extract_tables', { filePath: p1 }],
      ['pdf-reader-mcp:extract_tables', { filePath: p2 }],
      ['pdf-reader-mcp:extract_tables', { filePath: p3 }],
      ['read_pdf', { url: 'https://x/01.pdf', path: p1 }],
    ]);
  });

  it('kind の混ざった文書（comparison 3 件 + unknown 1 件）は、pdf-reader-mcp の分が 4 件と read_pdf の 5 件', async () => {
    // Issue #172 の 0020006-036 の形。DB では unknown を先頭に入れ、002 の kind の順に並び直ることも見る
    seedDoc('pp-009-c', [
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
      ...THREE_COMPARISONS,
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-c' },
      { dbPath }
    )) as InspectResult;

    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:read_url', { url: 'https://x/01.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/02.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/03.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/u.pdf', pages: '1' }],
      ['read_pdf', { url: 'https://x/01.pdf' }],
    ]);
  });

  it('kind の混ざった文書を save: true で呼ぶと、comparison 3 件は extract_tables、unknown は summarize', async () => {
    seedDoc('pp-009-d', [
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
      ...THREE_COMPARISONS,
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-d', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    const base = resolve(filesDir, 'kaisei', 'pp-009-d');
    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:extract_tables', { filePath: join(base, '01.pdf') }],
      ['pdf-reader-mcp:extract_tables', { filePath: join(base, '02.pdf') }],
      ['pdf-reader-mcp:extract_tables', { filePath: join(base, '03.pdf') }],
      ['pdf-reader-mcp:summarize', { filePath: join(base, 'u.pdf') }],
      ['read_pdf', { url: 'https://x/01.pdf', path: join(base, '01.pdf') }],
    ]);
  });

  it('pdf-reader-mcp の分の順は attachedPdfs と同じ（url / filePath が 1 件ずつ対応する）', async () => {
    seedDoc('pp-009-e', [
      { title: '通知', url: 'https://x/n.pdf', kind: 'notice' },
      { title: '別紙1 計算明細書', url: 'https://x/a1.pdf', kind: 'attachment' },
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
      { title: '別紙2 様式', url: 'https://x/a2.pdf', kind: 'attachment' },
      ...THREE_COMPARISONS,
      { title: 'Q&A', url: 'https://x/q.pdf', kind: 'qa-pdf' },
    ]);

    const plain = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-e' },
      { dbPath }
    )) as InspectResult;
    expect(plain.attachedPdfs).toHaveLength(8);
    expect(readerActions(plain).map((a) => a.example?.url)).toEqual(
      plain.attachedPdfs.map((p) => p.url)
    );
    expect(plain.next_actions).toHaveLength(plain.attachedPdfs.length + 1);
    expect(plain.next_actions?.at(-1)?.action).toBe('read_pdf');

    const saved = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-e', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;
    const pathOf = (url: string) => saved.saved?.find((s) => s.url === url)?.path;
    expect(readerActions(saved).map((a) => a.example?.filePath)).toEqual(
      saved.attachedPdfs.map((p) => pathOf(p.url))
    );
    expect(saved.next_actions).toHaveLength(saved.attachedPdfs.length + 1);
  });

  it('保存に失敗した PDF だけが read_url になり、ほかの同じ kind の PDF は extract_tables のまま（011 は変えない）', async () => {
    seedDoc('pp-009-f', [
      { title: '別紙1（PDF/221KB）', url: 'https://x/01.pdf', kind: 'comparison' },
      { title: '別紙2（PDF/449KB）', url: 'https://x/missing.pdf', kind: 'comparison' },
      { title: '別紙3（PDF/120KB）', url: 'https://x/03.pdf', kind: 'comparison' },
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-f', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    const base = resolve(filesDir, 'kaisei', 'pp-009-f');
    expect(r.saved?.find((s) => s.url === 'https://x/missing.pdf')?.path).toBeNull();
    expect(readerActions(r).map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:extract_tables', { filePath: join(base, '01.pdf') }],
      ['pdf-reader-mcp:read_url', { url: 'https://x/missing.pdf', splitColumns: 2 }],
      ['pdf-reader-mcp:extract_tables', { filePath: join(base, '03.pdf') }],
    ]);
  });

  it('件数の上限は設けない（同じ kind の PDF が 25 件なら pdf-reader-mcp の分も 25 件）', async () => {
    const many: PdfRow[] = Array.from({ length: 25 }, (_, i) => ({
      title: `別紙${i + 1} 様式`,
      url: `https://x/f${String(i + 1).padStart(2, '0')}.pdf`,
      kind: 'attachment',
    }));
    seedDoc('pp-009-g', many);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-g' },
      { dbPath }
    )) as InspectResult;

    expect(r.attachedPdfs).toHaveLength(25);
    expect(readerActions(r)).toHaveLength(25);
    expect(readerActions(r).map((a) => a.example?.url)).toEqual(r.attachedPdfs.map((p) => p.url));
    expect(r.next_actions).toHaveLength(26);
  });

  it('kind で 1 件に絞ったときは、今までどおり pdf-reader-mcp の 1 件と read_pdf の 2 件', async () => {
    seedDoc('pp-009-h', [
      ...THREE_COMPARISONS,
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-h', kind: 'unknown' },
      { dbPath }
    )) as InspectResult;

    expect(r.next_actions?.map((a) => [a.action, a.example])).toEqual([
      ['pdf-reader-mcp:read_url', { url: 'https://x/u.pdf', pages: '1' }],
      ['read_pdf', { url: 'https://x/u.pdf' }],
    ]);
  });

  it('kind で絞った後も同じ kind の PDF が複数あれば、それぞれに 1 件', async () => {
    seedDoc('pp-009-i', [
      ...THREE_COMPARISONS,
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-i', kind: 'comparison' },
      { dbPath }
    )) as InspectResult;

    expect(readerActions(r).map((a) => a.example?.url)).toEqual([
      'https://x/01.pdf',
      'https://x/02.pdf',
      'https://x/03.pdf',
    ]);
    expect(r.next_actions).toHaveLength(4);
  });
});

describe('SPEC-NTA-INSPECT-PDF-META-009 PDF が 2 件以上あるとき、read_pdf の reason にほかの PDF の差し替えを書く', () => {
  it('save 無し: read_pdf の reason は attachedPdfs[].url と saved[].path を挙げる', async () => {
    seedDoc('pp-009-r1', THREE_COMPARISONS);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-r1' },
      { dbPath }
    )) as InspectResult;

    const last = r.next_actions?.at(-1);
    expect(last?.action).toBe('read_pdf');
    expect(last?.reason).toContain('attachedPdfs[].url');
    expect(last?.reason).toContain('saved[].path');
  });

  it('save: true: read_pdf の reason は attachedPdfs[].url と saved[].path を挙げ、example は先頭の PDF の { url, path }', async () => {
    seedDoc('pp-009-r2', THREE_COMPARISONS);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-r2', save: true },
      { dbPath, filesDir, fetchImpl: pdfFetch() }
    )) as InspectResult;

    const last = r.next_actions?.at(-1);
    expect(last?.action).toBe('read_pdf');
    expect(last?.reason).toContain('attachedPdfs[].url');
    expect(last?.reason).toContain('saved[].path');
    expect(last?.example).toEqual({
      url: 'https://x/01.pdf',
      path: resolve(filesDir, 'kaisei', 'pp-009-r2', '01.pdf'),
    });
  });

  it('read_pdf は最後の 1 件だけ（PDF の件数によらない）', async () => {
    seedDoc('pp-009-r3', [
      { title: '資料', url: 'https://x/u.pdf', kind: 'unknown' },
      ...THREE_COMPARISONS,
    ]);
    const r = (await handleNtaInspectPdfMeta(
      { docType: 'kaisei', docId: 'pp-009-r3' },
      { dbPath }
    )) as InspectResult;

    const generic = (r.next_actions ?? []).filter((a) => a.action === 'read_pdf');
    expect(generic).toHaveLength(1);
    expect(r.next_actions?.at(-1)?.action).toBe('read_pdf');
  });
});
