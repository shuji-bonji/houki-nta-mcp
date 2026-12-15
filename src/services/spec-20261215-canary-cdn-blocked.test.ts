/**
 * 差分 specs/changes/20261215-canary-cdn-blocked/（PR #168、nta #167）の受入テスト（サービス層）。
 *
 * - cli_health_check: SPEC-NTA-CLI-HEALTH-CHECK-008・009・010（ADDED）
 *
 * 期待値は差分の spec.md と proposal.md の本文・「例:」・表から決めている。
 * 国税庁サイトには接続しない（`fetchImpl` で応答を差し替える）。
 * CLI の表示と終了コードは src/spec-20261215-canary-cdn-blocked-cli.test.ts で確かめる。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { detectBaselineDrift } from './baseline-drift.js';
import { CANARY_TARGETS, runHealthCheck } from './health-check.js';
import { fetchNtaPage, getCdnBlockEvidence, NtaFetchError } from './nta-scraper.js';

/* -------------------------------------------------------------------------- */
/* 共通の準備                                                                  */
/* -------------------------------------------------------------------------- */

const MENU_URL = 'https://www.nta.go.jp/law/tsutatsu/menu.htm';

/** 403 の応答。headers に応答のヘッダーを入れる */
function forbidden(headers: Record<string, string>): Response {
  return new Response('<html><body>403 ERROR</body></html>', {
    status: 403,
    statusText: 'Forbidden',
    headers,
  });
}

const CLOUDFRONT_HEADERS = {
  server: 'CloudFront',
  'x-cache': 'Error from cloudfront',
  'x-amz-cf-id': 'abc',
};

/** fetchNtaPage が投げた例外を返す（投げなければ失敗にする） */
async function caught(fetchImpl: typeof fetch): Promise<unknown> {
  try {
    await fetchNtaPage('https://www.nta.go.jp/taxes/shiraberu/taxanswer/shohi/6101.htm', {
      fetchImpl,
      maxRetries: 0,
    });
  } catch (err) {
    return err;
  }
  throw new Error('fetchNtaPage が例外を投げませんでした');
}

/** 代表ページの URL → fixture のファイル名（200 で返すもの） */
const FIXTURES: Record<string, string> = {
  'https://www.nta.go.jp/law/tsutatsu/kihon/shohi/01/04.htm':
    'www.nta.go.jp_law_tsutatsu_kihon_shohi_01_04.htm',
  'https://www.nta.go.jp/law/tsutatsu/kihon/sisan/sozoku2/01.htm':
    'www.nta.go.jp_law_tsutatsu_kihon_sisan_sozoku2_01.htm',
  'https://www.nta.go.jp/law/tsutatsu/kihon/shohi/kaisei/kaisei_a.htm':
    'www.nta.go.jp_law_tsutatsu_kihon_shohi_kaisei_kaisei_a.htm',
  'https://www.nta.go.jp/law/jimu-unei/jimu.htm': 'www.nta.go.jp_law_jimu-unei_jimu.htm',
  'https://www.nta.go.jp/law/bunshokaito/01.htm': 'www.nta.go.jp_law_bunshokaito_01.htm',
  'https://www.nta.go.jp/taxes/shiraberu/taxanswer/shohi/6101.htm':
    'www.nta.go.jp_taxes_shiraberu_taxanswer_shohi_6101.htm',
  'https://www.nta.go.jp/law/shitsugi/shohi/02/19.htm':
    'www.nta.go.jp_law_shitsugi_shohi_02_19.htm',
};

function fixtureResponse(url: string): Response | undefined {
  const name = FIXTURES[url];
  if (name === undefined) return undefined;
  const html = readFileSync(resolve(import.meta.dirname, `../../tests/fixtures/${name}`), 'utf8');
  // fixture は UTF-8 で保存してある（meta の charset と違うことがあるので、ヘッダーで UTF-8 を指定する）
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', server: 'Apache' },
  });
}

/** URL ごとに応答を決める fetchImpl。responder が undefined を返した URL は fixture を返す */
function fetchBy(responder: (url: string) => Response | undefined): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const r = responder(url) ?? fixtureResponse(url);
    if (r === undefined) throw new Error(`テストの応答が用意されていない URL: ${url}`);
    return r;
  }) as typeof fetch;
}

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-CLI-HEALTH-CHECK-008                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-CLI-HEALTH-CHECK-008 国税庁サイトへの取得が HTTP 403 で、応答の server が CloudFront なら、配信網に拒否された取得として扱い、根拠のヘッダーを残す', () => {
  it('SPEC-NTA-CLI-HEALTH-CHECK-008 403・server: CloudFront・x-cache・x-amz-cf-id は拒否で、3 項目を残す', async () => {
    const err = await caught(fetchBy(() => forbidden(CLOUDFRONT_HEADERS)));
    expect(err).toBeInstanceOf(NtaFetchError);
    expect((err as NtaFetchError).status).toBe(403);
    expect(getCdnBlockEvidence(err)).toEqual({
      server: 'CloudFront',
      xCache: 'Error from cloudfront',
      cfId: 'abc',
    });
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-008 403・server: Apache（元のサーバーが返した 403）は拒否でない', async () => {
    const err = await caught(
      fetchBy(() => forbidden({ server: 'Apache', 'x-cache': 'Error from cloudfront' }))
    );
    expect(err).toBeInstanceOf(NtaFetchError);
    expect(getCdnBlockEvidence(err)).toBeNull();
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-008 server の値の大文字と小文字は区別しない（server: cloudfront も拒否）', async () => {
    const err = await caught(fetchBy(() => forbidden({ server: 'cloudfront' })));
    expect(getCdnBlockEvidence(err)).toEqual({ server: 'cloudfront', xCache: null, cfId: null });
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-008 ヘッダーが server だけなら xCache・cfId は null', async () => {
    const err = await caught(fetchBy(() => forbidden({ server: 'CloudFront' })));
    expect(getCdnBlockEvidence(err)).toEqual({ server: 'CloudFront', xCache: null, cfId: null });
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-008 403 でない応答（404・server: CloudFront）は拒否でない', async () => {
    const err = await caught(
      fetchBy(
        () =>
          new Response('', {
            status: 404,
            statusText: 'Not Found',
            headers: { server: 'CloudFront' },
          })
      )
    );
    expect(getCdnBlockEvidence(err)).toBeNull();
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-008 NtaFetchError でない値は拒否でない', () => {
    expect(getCdnBlockEvidence(new Error('HTTP 403 Forbidden'))).toBeNull();
    expect(getCdnBlockEvidence(undefined)).toBeNull();
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-008 拒否されても取り直さない（要求は 1 回）', async () => {
    let calls = 0;
    const fetchImpl = fetchBy(() => {
      calls++;
      return forbidden(CLOUDFRONT_HEADERS);
    });
    await expect(
      fetchNtaPage('https://www.nta.go.jp/law/tsutatsu/menu.htm', {
        fetchImpl,
        maxRetries: 3,
        retryBaseMs: 1,
      })
    ).rejects.toBeInstanceOf(NtaFetchError);
    expect(calls).toBe(1);
  });
});

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-CLI-HEALTH-CHECK-009                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-CLI-HEALTH-CHECK-009 --health-check は、配信網に拒否された代表ページを blocked にして別に数える', () => {
  /** 拒否する代表ページ（fixture の無い 2 件） */
  const BLOCKED_URLS = new Set([
    'https://www.nta.go.jp/law/tsutatsu/kihon/shotoku/02/04.htm',
    'https://www.nta.go.jp/law/tsutatsu/kihon/hojin/01/01_03.htm',
  ]);

  it('SPEC-NTA-CLI-HEALTH-CHECK-009 9 件のうち 2 件が拒否・7 件が 200 なら ok: 7・fail: 0・blocked: 2', async () => {
    const result = await runHealthCheck({
      requestIntervalMs: 0,
      fetchImpl: fetchBy((url) =>
        BLOCKED_URLS.has(url)
          ? forbidden({ ...CLOUDFRONT_HEADERS, 'x-amz-cf-id': `id-${url.length}` })
          : undefined
      ),
    });

    expect(result.results).toHaveLength(CANARY_TARGETS.length);
    expect(result.ok).toBe(7);
    expect(result.fail).toBe(0);
    expect(result.blocked).toBe(2);
    expect(result.ok + result.fail + result.blocked).toBe(9);

    const blocked = result.results.filter((r) => r.status === 'blocked');
    expect(blocked.map((r) => r.url).sort()).toEqual([...BLOCKED_URLS].sort());
    for (const r of blocked) {
      expect(r.error).toBe('fetch: HTTP 403 Forbidden（国税庁サイトの配信網が要求を拒否しました）');
      expect(r.blocked).toEqual({
        server: 'CloudFront',
        xCache: 'Error from cloudfront',
        cfId: `id-${r.url.length}`,
      });
    }
    for (const r of result.results.filter((r) => r.status !== 'blocked')) {
      expect(r.status).toBe('ok');
      expect(r).not.toHaveProperty('blocked');
    }
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-009 server が CloudFront でない 403 は fail のまま（blocked を付けない）', async () => {
    const result = await runHealthCheck({
      requestIntervalMs: 0,
      fetchImpl: fetchBy((url) =>
        BLOCKED_URLS.has(url) ? forbidden({ server: 'Apache' }) : undefined
      ),
    });

    expect(result.ok).toBe(7);
    expect(result.fail).toBe(2);
    expect(result.blocked).toBe(0);
    const failed = result.results.filter((r) => r.status === 'fail');
    expect(failed).toHaveLength(2);
    for (const r of failed) {
      expect(r.error).toBe('fetch: HTTP 403 Forbidden');
      expect(r).not.toHaveProperty('blocked');
    }
  });
});

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-CLI-HEALTH-CHECK-010                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-CLI-HEALTH-CHECK-010 --check-baseline-drift は、menu.htm の取得が配信網に拒否されたら、判定せずに menuStatus: "blocked" を出して終わる', () => {
  const MENU_HTML = `
    <html><body>
      <a href="/law/tsutatsu/kihon/shohi/01.htm">消基通</a>
    </body></html>
  `;
  const TARGETS = [
    {
      doc_type: 'tsutatsu-shohi',
      label: '消基通 第1章 第4節',
      url: 'https://www.nta.go.jp/law/tsutatsu/kihon/shohi/01/04.htm',
    },
  ];

  it('SPEC-NTA-CLI-HEALTH-CHECK-010 menu.htm が 403・server: CloudFront なら menuStatus: blocked・entries: []・menuEntryCount: 0・driftCount: 0 と blocked の 3 項目', async () => {
    const result = await detectBaselineDrift({
      menuUrl: MENU_URL,
      targets: TARGETS,
      maxRetries: 0,
      fetchImpl: fetchBy(() => forbidden(CLOUDFRONT_HEADERS)),
    });

    expect(result.menuStatus).toBe('blocked');
    expect(result.entries).toEqual([]);
    expect(result.menuEntryCount).toBe(0);
    expect(result.driftCount).toBe(0);
    expect(result.menuUrl).toBe(MENU_URL);
    expect(result.blocked).toEqual({
      server: 'CloudFront',
      xCache: 'Error from cloudfront',
      cfId: 'abc',
    });
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-010 menu.htm を取得できたら menuStatus: ok で blocked を付けない', async () => {
    const result = await detectBaselineDrift({
      menuUrl: MENU_URL,
      targets: TARGETS,
      maxRetries: 0,
      fetchImpl: fetchBy(
        () =>
          new Response(MENU_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8', server: 'Apache' },
          })
      ),
    });

    expect(result.menuStatus).toBe('ok');
    expect(result).not.toHaveProperty('blocked');
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]?.status).toBe('ok');
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-010 menuHtml を直接渡したときも menuStatus: ok', async () => {
    const result = await detectBaselineDrift({
      menuHtml: MENU_HTML,
      menuUrl: MENU_URL,
      targets: TARGETS,
    });
    expect(result.menuStatus).toBe('ok');
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-010 menu.htm が 403・server: Apache なら今までどおり例外を投げる', async () => {
    await expect(
      detectBaselineDrift({
        menuUrl: MENU_URL,
        targets: TARGETS,
        maxRetries: 0,
        fetchImpl: fetchBy(() => forbidden({ server: 'Apache' })),
      })
    ).rejects.toBeInstanceOf(NtaFetchError);
  });
});
