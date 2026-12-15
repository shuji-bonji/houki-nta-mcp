/**
 * 差分 specs/changes/20261215-canary-cdn-blocked/（PR #168、nta #167）の受入テスト（CLI）。
 *
 * - cli_health_check: SPEC-NTA-CLI-HEALTH-CHECK-009・010（ADDED）の表示と終了コード
 *
 * 期待値は差分の spec.md と proposal.md の本文・「例:」・表から決めている。
 * 国税庁サイトには接続しない（runHealthCheck・detectBaselineDrift を差し替える）。
 * 結果の中身（status・件数・menuStatus）は src/services/spec-20261215-canary-cdn-blocked.test.ts で確かめる。
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./services/baseline-drift.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/baseline-drift.js')>();
  return { ...actual, detectBaselineDrift: vi.fn() };
});
vi.mock('./services/health-check.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/health-check.js')>();
  return { ...actual, runHealthCheck: vi.fn() };
});

import { runCliIfRequested } from './cli.js';
import { detectBaselineDrift } from './services/baseline-drift.js';
import { runHealthCheck } from './services/health-check.js';

/* -------------------------------------------------------------------------- */
/* 共通の準備                                                                  */
/* -------------------------------------------------------------------------- */

const stdout: string[] = [];
const stderr: string[] = [];
let dir: string;

beforeEach(() => {
  stdout.length = 0;
  stderr.length = 0;
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    stdout.push(String(chunk));
    return true;
  });
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    stderr.push(String(chunk));
    return true;
  });
  // process.exit で vitest が止まらないようにする（呼ばれたら例外にして、渡された終了コードを残す）
  vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
    process.exitCode = code ?? 0;
    throw new Error(`process.exit(${code})`);
  }) as never);
  dir = mkdtempSync(join(tmpdir(), 'houki-nta-cdn-blocked-cli-'));
  // baseline の最終実行は一時ディレクトリから読む（利用者の baseline に触れない）
  vi.stubEnv('HOUKI_NTA_BASELINE_DIR', dir);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(runHealthCheck).mockReset();
  vi.mocked(detectBaselineDrift).mockReset();
  process.exitCode = undefined;
  rmSync(dir, { recursive: true, force: true });
});

const out = () => stdout.join('');
const errLines = () =>
  stderr
    .join('')
    .split('\n')
    .filter((l) => l.length > 0);

async function run(argv: string[]): Promise<number> {
  try {
    await runCliIfRequested(argv);
  } catch (e) {
    if (!(e instanceof Error && e.message.startsWith('process.exit('))) throw e;
  }
  const code = process.exitCode;
  return typeof code === 'number' ? code : 0;
}

const EVIDENCE = { server: 'CloudFront', xCache: 'Error from cloudfront', cfId: 'abc' };

type Status = 'ok' | 'fail' | 'blocked';

/** runHealthCheck の結果を作る。statuses の順に代表ページの結果を並べる */
function healthResult(statuses: Status[]) {
  const results = statuses.map((status, i) => ({
    doc_type: `type-${i}`,
    label: `代表ページ ${i}`,
    url: `https://www.nta.go.jp/page-${i}.htm`,
    status,
    fetchMs: 10,
    ...(status === 'fail' ? { error: 'parse: 本体セレクタが見つかりません' } : {}),
    ...(status === 'blocked'
      ? {
          error: 'fetch: HTTP 403 Forbidden（国税庁サイトの配信網が要求を拒否しました）',
          blocked: EVIDENCE,
        }
      : {}),
  }));
  return {
    ranAt: '2026-12-15T00:00:00.000Z',
    durationMs: 9900,
    results,
    ok: statuses.filter((s) => s === 'ok').length,
    fail: statuses.filter((s) => s === 'fail').length,
    blocked: statuses.filter((s) => s === 'blocked').length,
  };
}

const repeat = (s: Status, n: number): Status[] => Array.from({ length: n }, () => s);

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-CLI-HEALTH-CHECK-009                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-CLI-HEALTH-CHECK-009 --health-check の表示と、--strict で拒否だけなら終了コード 2', () => {
  it('SPEC-NTA-CLI-HEALTH-CHECK-009 7 件 ok・2 件 blocked なら、まとめの行は [health-check] 7/9 OK, fail=0, blocked=2、拒否の行の印は ⊘、JSON に blocked: 2', async () => {
    vi.mocked(runHealthCheck).mockResolvedValue(
      healthResult([...repeat('ok', 7), ...repeat('blocked', 2)]) as never
    );
    const code = await run(['--health-check']);
    expect(code).toBe(0);
    expect(errLines()).toContain('[health-check] 7/9 OK, fail=0, blocked=2 (9.9s)');
    expect(errLines().filter((l) => /^ {2}⊘ /.test(l))).toHaveLength(2);
    expect(errLines().filter((l) => /^ {2}✓ /.test(l))).toHaveLength(7);
    const json = JSON.parse(out());
    expect(json.ok).toBe(7);
    expect(json.fail).toBe(0);
    expect(json.blocked).toBe(2);
    expect(json.results[7].status).toBe('blocked');
    expect(json.results[7].blocked).toEqual(EVIDENCE);
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-009 --strict・fail 0・blocked 2 なら終了コード 2、最後の行は --strict: 2 canary blocked by CDN → exit 2', async () => {
    vi.mocked(runHealthCheck).mockResolvedValue(
      healthResult([...repeat('ok', 7), ...repeat('blocked', 2)]) as never
    );
    const code = await run(['--health-check', '--strict']);
    expect(code).toBe(2);
    expect(errLines().at(-1)).toBe('[health-check] --strict: 2 canary blocked by CDN → exit 2');
    // 標準出力の JSON は終了の前に出ている
    expect(JSON.parse(out()).blocked).toBe(2);
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-009 --strict・fail 1・blocked 1 なら終了コード 1、最後の行は --strict: 1 canary failed → exit 1', async () => {
    vi.mocked(runHealthCheck).mockResolvedValue(
      healthResult([...repeat('ok', 7), 'fail', 'blocked']) as never
    );
    const code = await run(['--health-check', '--strict']);
    expect(code).toBe(1);
    expect(errLines()).toContain('[health-check] 7/9 OK, fail=1, blocked=1 (9.9s)');
    expect(errLines().filter((l) => /^ {2}✗ /.test(l))).toHaveLength(1);
    expect(errLines().at(-1)).toBe('[health-check] --strict: 1 canary failed → exit 1');
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-009 --strict・fail 0・blocked 0 なら終了コード 0、まとめの行は 9/9 OK, fail=0, blocked=0', async () => {
    vi.mocked(runHealthCheck).mockResolvedValue(healthResult(repeat('ok', 9)) as never);
    const code = await run(['--health-check', '--strict']);
    expect(code).toBe(0);
    expect(errLines()).toContain('[health-check] 9/9 OK, fail=0, blocked=0 (9.9s)');
    expect(errLines().some((l) => l.includes('--strict:'))).toBe(false);
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-009 --strict が無ければ、fail と blocked があっても終了コード 0', async () => {
    vi.mocked(runHealthCheck).mockResolvedValue(
      healthResult([...repeat('ok', 6), 'fail', 'blocked', 'blocked']) as never
    );
    const code = await run(['--health-check']);
    expect(code).toBe(0);
    expect(errLines()).toContain('[health-check] 6/9 OK, fail=1, blocked=2 (9.9s)');
  });
});

/* -------------------------------------------------------------------------- */
/* SPEC-NTA-CLI-HEALTH-CHECK-010                                               */
/* -------------------------------------------------------------------------- */

describe('SPEC-NTA-CLI-HEALTH-CHECK-010 --check-baseline-drift は、menu.htm の取得が配信網に拒否されたら判定せず、--strict なら終了コード 2', () => {
  const blockedResult = () => ({
    ranAt: '2026-12-15T00:00:00.000Z',
    durationMs: 300,
    menuUrl: 'https://www.nta.go.jp/law/tsutatsu/menu.htm',
    menuStatus: 'blocked',
    blocked: EVIDENCE,
    menuEntryCount: 0,
    entries: [],
    driftCount: 0,
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-010 --strict が無ければ、まとめの行を出し、JSON は menuStatus: blocked・entries: []・driftCount: 0 で、終了コード 0', async () => {
    vi.mocked(detectBaselineDrift).mockResolvedValue(blockedResult() as never);
    const code = await run(['--check-baseline-drift']);
    expect(code).toBe(0);
    expect(errLines()).toContain(
      '[drift-check] menu.htm の取得を国税庁サイトの配信網が拒否しました（HTTP 403）。判定していません (0.3s)'
    );
    // 判定していないので、判定の件数のまとめの行（007）は出さない
    expect(errLines().some((l) => /^\[drift-check\] \d+\/\d+ OK/.test(l))).toBe(false);
    const json = JSON.parse(out());
    expect(json.menuStatus).toBe('blocked');
    expect(json.entries).toEqual([]);
    expect(json.menuEntryCount).toBe(0);
    expect(json.driftCount).toBe(0);
    expect(json.blocked).toEqual(EVIDENCE);
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-010 --strict 付きなら終了コード 2、最後の行は --strict: menu.htm blocked by CDN → exit 2', async () => {
    vi.mocked(detectBaselineDrift).mockResolvedValue(blockedResult() as never);
    const code = await run(['--check-baseline-drift', '--strict']);
    expect(code).toBe(2);
    expect(errLines().at(-1)).toBe('[drift-check] --strict: menu.htm blocked by CDN → exit 2');
    expect(JSON.parse(out()).menuStatus).toBe('blocked');
  });

  it('SPEC-NTA-CLI-HEALTH-CHECK-010 menuStatus: ok で drift があれば、--strict で今までどおり終了コード 1', async () => {
    vi.mocked(detectBaselineDrift).mockResolvedValue({
      ranAt: '2026-12-15T00:00:00.000Z',
      durationMs: 0,
      menuUrl: 'https://www.nta.go.jp/law/tsutatsu/menu.htm',
      menuStatus: 'ok',
      menuEntryCount: 10,
      entries: [
        {
          doc_type: 'tsutatsu-sozoku',
          label: '相基通',
          baselineUrl: 'https://www.nta.go.jp/law/tsutatsu/kihon/sisan/sozoku/01.htm',
          status: 'missing',
          message: 'baseline (sisan/sozoku) が menu から消滅 (soft-404 予備軍)',
        },
      ],
      driftCount: 1,
    } as never);
    const code = await run(['--check-baseline-drift', '--strict']);
    expect(code).toBe(1);
    expect(JSON.parse(out()).menuStatus).toBe('ok');
    expect(errLines().at(-1)).toBe('[drift-check] --strict: 1 drift detected → exit 1');
  });
});
