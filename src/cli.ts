/**
 * CLI mode — `houki-nta-mcp --bulk-download` 等の対話的サブコマンド
 *
 * 使い方:
 *   houki-nta-mcp                              # MCP サーバ起動（既定）
 *   houki-nta-mcp --bulk-download              # 消基通を bulk DL（5〜10 分）
 *   houki-nta-mcp --bulk-download --tsutatsu=消費税法基本通達
 *   houki-nta-mcp --db-path=/path/to/cache.db --bulk-download
 *   houki-nta-mcp --version
 *   houki-nta-mcp --help
 *
 * 注意: MCP サーバ起動モードでは stdio プロトコルを使うため `console.log` 禁止。
 *       CLI モードでは stdout に出力して OK。
 */

import { runStatus } from './cli-status.js';
import { PACKAGE_INFO } from './config.js';
import type { QaTopic } from './constants.js';
import {
  BUNSHO_MAIN_TAXONOMIES,
  BUNSHO_TAXONOMY_GROUPS,
  bunshoMainTaxonomy,
  QA_TOPICS,
  TAX_ANSWER_TAXONOMIES,
  TSUTATSU_URL_ROOTS,
} from './constants.js';
import {
  closeDb,
  DbEntryError,
  type DbLocation,
  type DbState,
  defaultDbPath,
  guideCommand,
  openDb,
  openExistingDb,
  openIngestDb,
  resolveDbLocation,
} from './db/index.js';
import { SCHEMA_VERSION } from './db/schema.js';
import { detectBaselineDrift } from './services/baseline-drift.js';
import {
  computeBulkAggregation,
  type DocSnapshot,
  recordBulkRun,
} from './services/bulk-aggregation.js';
import { bulkDownloadTsutatsu } from './services/bulk-downloader.js';
import { bulkDownloadBunshokaitou } from './services/bunshokaitou-bulk-downloader.js';
import { findStaleSections } from './services/db-search.js';
import { snapshotDocumentTable } from './services/db-snapshot.js';
import { runHealthCheck } from './services/health-check.js';
import { loadBaseline } from './services/health-store.js';
import { markAndCount } from './services/index-status.js';
import { bulkDownloadJimuUnei } from './services/jimu-unei-bulk-downloader.js';
import { bulkDownloadKaisei, KAISEI_INDEX_URLS } from './services/kaisei-bulk-downloader.js';
import { bulkDownloadQa } from './services/qa-bulk-downloader.js';
import { bulkDownloadTaxAnswer } from './services/tax-answer-bulk-downloader.js';

interface CliArgs {
  bulkDownload: boolean;
  /** すべての登録通達を順次 bulk DL する */
  bulkDownloadAll: boolean;
  /** Phase 3b: 改正通達 bulk DL */
  bulkDownloadKaisei: boolean;
  /** Phase 3b alpha.2: 事務運営指針 bulk DL */
  bulkDownloadJimuUnei: boolean;
  /** Phase 3b alpha.3: 文書回答事例 bulk DL */
  bulkDownloadBunshokaitou: boolean;
  /** --bunsho-taxonomy=<csv> 文書回答事例 bulk DL の税目絞り込み */
  bunshoTaxonomies: string[] | undefined;
  /** Phase 3c: タックスアンサー bulk DL */
  bulkDownloadTaxAnswer: boolean;
  /** --tax-answer-taxonomy=<csv> タックスアンサー bulk DL の税目絞り込み */
  taxAnswerTaxonomies: string[] | undefined;
  /** Phase 3c: 質疑応答事例 bulk DL */
  bulkDownloadQa: boolean;
  /** --qa-topic=<csv> 質疑応答事例 bulk DL の税目絞り込み */
  qaTopics: QaTopic[] | undefined;
  /** v0.4.0: 通達本体 + 改正通達 + 事務運営指針 + 文書回答事例 を一括 bulk DL */
  bulkDownloadEverything: boolean;
  /** Issue #35: まず数分で試す入口。`--tsutatsu` の通達 1 本（既定: 消費税法基本通達）だけを投入する */
  quickstart: boolean;
  /** Issue #25: 税目フラグに渡された、一覧に無い値（あれば CLI は何もせず exit 2。v0.23.x までは 1） */
  invalidTaxonomyValues: InvalidTaxonomyValue[];
  /** N 日より古い section を列挙（dry-run）。`--refresh-stale=<days>` */
  staleDays: number | undefined;
  /** stale section を実際に再 DL する（要 --refresh-stale） */
  refreshStale: boolean;
  /** Phase 5 Resilience: 6 種別の代表 URL を canary fetch + parse 検証 */
  healthCheck: boolean;
  /** Phase 5 Resilience Lv-3b: menu.htm を真の正典として CANARY_TARGETS の drift を検知 */
  checkBaselineDrift: boolean;
  /** --health-check / --check-baseline-drift 時に fail があれば exit code 非ゼロ（CI 用） */
  strict: boolean;
  /** v0.25.0（#138、cli_status）: DB の場所と、それを決めた設定、種別ごとの件数を出す。DB を作らず、移行もしない */
  status: boolean;
  tsutatsu: string;
  dbPath: string | undefined;
  refresh: boolean;
  help: boolean;
  version: boolean;
  /**
   * v0.24.0（SPEC-NTA-CLI-ENTRY-006〜008）: 引数の誤り。あれば CLI は何もせず、messages を標準エラー出力に出し、
   * showUsage なら使い方を標準出力に出して、終了コード 2 で終わる
   */
  argError?: CliArgError;
}

/** 引数の誤り（形・値・組み合わせ） */
export interface CliArgError {
  kind: 'shape' | 'value' | 'combination';
  /** 標準エラー出力に出す行（値の誤りは誤った値 1 つにつき 1 行） */
  messages: string[];
  /** 使い方も出すか（値の誤りと、値を取るフラグに値が無いときは出さない） */
  showUsage: boolean;
}

/** Issue #25: 税目フラグに渡された値のうち、一覧に無かったもの */
export interface InvalidTaxonomyValue {
  /** 例: `--bunsho-taxonomy` */
  flag: string;
  /** 利用者が渡した値 */
  value: string;
  /** そのフラグで使える値（本庁・国税庁の表記） */
  allowed: readonly string[];
  /** 別表記など、`allowed` のほかに受け付ける値（無ければ空） */
  aliases: readonly string[];
}

/** 文書回答事例の税目の別表記（本庁の表記を除いたもの）。エラー文に添える */
const BUNSHO_TAXONOMY_ALIASES: readonly string[] = BUNSHO_TAXONOMY_GROUPS.flatMap((g) =>
  g.slice(1)
);

/**
 * Issue #25: `--bunsho-taxonomy` などの CSV を分割し、一覧に無い値を集める。
 *
 * v0.14.1 までは値を見ずに渡していたため、税目を打ち間違えても投入が 0 件で正常終了していた。
 *
 * @param csv フラグの `=` の右側
 * @param flag フラグ名（エラー文に出す）
 * @param allowed 使える値
 * @param normalize 別表記を正規化する関数。`undefined` を返す値は一覧に無い値として扱う
 */
function parseTaxonomyCsv(
  csv: string,
  flag: string,
  allowed: readonly string[],
  normalize: (value: string) => string | undefined,
  aliases: readonly string[] = []
): { values: string[]; invalid: InvalidTaxonomyValue[] } {
  const values: string[] = [];
  const invalid: InvalidTaxonomyValue[] = [];
  for (const raw of csv.split(',').map((v) => v.trim())) {
    if (!raw) continue;
    const normalized = normalize(raw);
    if (normalized === undefined) invalid.push({ flag, value: raw, allowed, aliases });
    else values.push(normalized);
  }
  return { values, invalid };
}

/** 処理を選ぶフラグ（SPEC-NTA-CLI-ENTRY-007） */
type CliAction =
  | 'help'
  | 'version'
  | 'quickstart'
  | 'bulkDownload'
  | 'bulkDownloadAll'
  | 'bulkDownloadKaisei'
  | 'bulkDownloadJimuUnei'
  | 'bulkDownloadBunshokaitou'
  | 'bulkDownloadTaxAnswer'
  | 'bulkDownloadQa'
  | 'bulkDownloadEverything'
  | 'refreshStale'
  | 'status'
  | 'healthCheck'
  | 'checkBaselineDrift';

/** 値を取らない、処理を選ぶフラグ */
const ACTION_FLAGS: Readonly<Record<string, CliAction>> = {
  '--help': 'help',
  '-h': 'help',
  '--version': 'version',
  '-v': 'version',
  '--quickstart': 'quickstart',
  '--bulk-download': 'bulkDownload',
  '--bulk-download-all': 'bulkDownloadAll',
  '--bulk-download-kaisei': 'bulkDownloadKaisei',
  '--bulk-download-jimu-unei': 'bulkDownloadJimuUnei',
  '--bulk-download-bunshokaitou': 'bulkDownloadBunshokaitou',
  '--bulk-download-tax-answer': 'bulkDownloadTaxAnswer',
  '--bulk-download-qa': 'bulkDownloadQa',
  '--bulk-download-everything': 'bulkDownloadEverything',
  '--status': 'status',
  '--health-check': 'healthCheck',
  '--check-baseline-drift': 'checkBaselineDrift',
};

/** 値を取らない、処理と一緒に使うフラグ */
const SWITCH_FLAGS: ReadonlySet<string> = new Set(['--refresh', '--apply', '--strict']);

/** 値を取るフラグ（`--名前=値` の形だけ。SPEC-NTA-CLI-ENTRY-006） */
const VALUE_FLAGS: ReadonlySet<string> = new Set([
  '--db-path',
  '--tsutatsu',
  '--bunsho-taxonomy',
  '--tax-answer-taxonomy',
  '--qa-topic',
  '--refresh-stale',
]);

/** 処理ごとに一緒に使えるフラグ（SPEC-NTA-CLI-ENTRY-007 の表） */
const ACCEPTED_FLAGS: Readonly<Record<CliAction, readonly string[]>> = {
  help: [],
  version: [],
  quickstart: ['--tsutatsu', '--refresh', '--db-path'],
  bulkDownload: ['--tsutatsu', '--refresh', '--db-path'],
  bulkDownloadAll: ['--refresh', '--db-path'],
  bulkDownloadKaisei: ['--refresh', '--db-path'],
  bulkDownloadJimuUnei: ['--refresh', '--db-path'],
  bulkDownloadBunshokaitou: ['--bunsho-taxonomy', '--refresh', '--db-path'],
  bulkDownloadTaxAnswer: ['--tax-answer-taxonomy', '--refresh', '--db-path'],
  bulkDownloadQa: ['--qa-topic', '--refresh', '--db-path'],
  bulkDownloadEverything: [
    '--bunsho-taxonomy',
    '--tax-answer-taxonomy',
    '--qa-topic',
    '--refresh',
    '--db-path',
  ],
  // --refresh は --apply があるときだけ（SPEC-NTA-CLI-REFRESH-007）
  refreshStale: ['--apply', '--db-path', '--refresh'],
  // v0.25.0（SPEC-NTA-CLI-ENTRY-007）: --status は --db-path だけと一緒に使える
  status: ['--db-path'],
  healthCheck: ['--strict'],
  checkBaselineDrift: ['--strict'],
};

/** 投入のフラグ（SPEC-NTA-DB-SCHEMA-021 の「投入」） */
const INGEST_ACTIONS: ReadonlySet<CliAction> = new Set([
  'quickstart',
  'bulkDownload',
  'bulkDownloadAll',
  'bulkDownloadKaisei',
  'bulkDownloadJimuUnei',
  'bulkDownloadBunshokaitou',
  'bulkDownloadTaxAnswer',
  'bulkDownloadQa',
  'bulkDownloadEverything',
]);

/** `--tsutatsu` で使える値（基本通達 4 種の正式名。SPEC-NTA-CLI-BULK-DOWNLOAD-011） */
const TSUTATSU_NAMES: readonly string[] = Object.keys(TSUTATSU_URL_ROOTS);

/** フラグの名前（`=` より前） */
function flagName(arg: string): string {
  const eq = arg.indexOf('=');
  return eq < 0 ? arg : arg.slice(0, eq);
}

/** SPEC-NTA-CLI-ENTRY-006: 形の誤り。最初の 1 つを返す */
function findShapeError(argv: readonly string[]): CliArgError | undefined {
  for (const arg of argv) {
    if (!arg.startsWith('-')) {
      return { kind: 'shape', messages: [`ERROR: 未知の引数: ${arg}`], showUsage: true };
    }
    const name = flagName(arg);
    const hasValue = arg.includes('=');
    if (VALUE_FLAGS.has(name)) {
      if (!hasValue || arg.length === name.length + 1) {
        return {
          kind: 'shape',
          messages: [`ERROR: ${name} は値を必要とします（${name}=<値> の形で指定してください）`],
          showUsage: false,
        };
      }
      continue;
    }
    if (!hasValue && (ACTION_FLAGS[arg] !== undefined || SWITCH_FLAGS.has(arg))) continue;
    return { kind: 'shape', messages: [`ERROR: 未知のフラグ: ${arg}`], showUsage: true };
  }
  return undefined;
}

/** SPEC-NTA-CLI-ENTRY-007: 組み合わせの誤り。前から最初の余分な引数を返す */
function findCombinationError(argv: readonly string[]): CliArgError | undefined {
  const actionArgs = argv.filter((a) => actionOf(a) !== undefined);
  if (actionArgs.length === 0) {
    return {
      kind: 'combination',
      messages: [`ERROR: 処理を選ぶフラグがありません（${argv[0]} だけでは何もしません）`],
      showUsage: true,
    };
  }
  const first = actionArgs[0];
  // 同じ処理を選ぶフラグを 2 回渡したとき（--status --status）の 2 回目も余分な引数にするため、位置で比べる（v0.25.0）
  const firstIndex = argv.indexOf(first);
  const action = actionOf(first) as CliAction;
  const accepted = new Set(ACCEPTED_FLAGS[action]);
  const hasApply = argv.includes('--apply');
  const seen = new Set<string>();
  for (const [i, arg] of argv.entries()) {
    const name = flagName(arg);
    let extra: boolean;
    if (i === firstIndex) extra = false;
    else if (actionOf(arg) !== undefined) extra = true;
    else if (seen.has(name)) extra = true;
    else if (!accepted.has(name)) extra = true;
    else extra = action === 'refreshStale' && name === '--refresh' && !hasApply;
    if (extra) {
      return { kind: 'combination', messages: [`ERROR: 余分な引数: ${arg}`], showUsage: true };
    }
    seen.add(name);
  }
  return undefined;
}

/** 処理を選ぶフラグなら、その処理 */
function actionOf(arg: string): CliAction | undefined {
  if (flagName(arg) === '--refresh-stale' && arg.includes('=')) return 'refreshStale';
  return ACTION_FLAGS[arg];
}

/**
 * argv をパース（process.argv.slice(2) を渡す前提）。
 *
 * v0.24.0（SPEC-NTA-CLI-ENTRY-006〜008、houki-nta-mcp #106）から、形 → 値 → 組み合わせの順に確かめ、
 * 誤りがあれば `argError` に入れる（呼び出し側は文を出して終了コード 2 で終わる）。v0.23.x までは
 * 知らない引数を読み飛ばし、処理を選ぶフラグが 2 つ以上なら決まった順で最初の 1 つだけを行っていた
 */
export function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = {
    bulkDownload: false,
    bulkDownloadAll: false,
    bulkDownloadKaisei: false,
    bulkDownloadJimuUnei: false,
    bulkDownloadBunshokaitou: false,
    bunshoTaxonomies: undefined,
    bulkDownloadTaxAnswer: false,
    taxAnswerTaxonomies: undefined,
    bulkDownloadQa: false,
    qaTopics: undefined,
    invalidTaxonomyValues: [],
    bulkDownloadEverything: false,
    quickstart: false,
    staleDays: undefined,
    refreshStale: false,
    healthCheck: false,
    checkBaselineDrift: false,
    strict: false,
    status: false,
    tsutatsu: '消費税法基本通達',
    dbPath: undefined,
    refresh: false,
    help: false,
    version: false,
  };

  // 1. 形（SPEC-NTA-CLI-ENTRY-006）
  const shape = findShapeError(argv);
  if (shape) {
    args.argError = shape;
    return args;
  }

  // 2. 値（SPEC-NTA-CLI-ENTRY-008）。誤った値は引数の順にすべて集める
  const valueErrors: string[] = [];
  for (const a of argv) {
    const action = actionOf(a);
    if (action === 'refreshStale') {
      const raw = a.slice('--refresh-stale='.length);
      if (/^[0-9]+$/.test(raw)) {
        args.staleDays = Number(raw);
      } else {
        valueErrors.push(
          `[houki-nta-mcp] --refresh-stale="${raw}" は使えません。0 以上の整数の日数を指定してください（例: --refresh-stale=90）`
        );
      }
      continue;
    }
    if (action !== undefined) {
      args[action] = true;
      continue;
    }
    if (a === '--strict') args.strict = true;
    else if (a === '--refresh') args.refresh = true;
    else if (a === '--apply') args.refreshStale = true;
    else if (a.startsWith('--bunsho-taxonomy=')) {
      // 国税局の別表記（souzoku 等）は本庁の表記に直してから索引を絞り込む
      const parsed = parseTaxonomyCsv(
        a.slice('--bunsho-taxonomy='.length),
        '--bunsho-taxonomy',
        BUNSHO_MAIN_TAXONOMIES,
        bunshoMainTaxonomy,
        BUNSHO_TAXONOMY_ALIASES
      );
      args.bunshoTaxonomies = parsed.values;
      args.invalidTaxonomyValues.push(...parsed.invalid);
      valueErrors.push(...formatInvalidLines(parsed.invalid));
    } else if (a.startsWith('--tax-answer-taxonomy=')) {
      const parsed = parseTaxonomyCsv(
        a.slice('--tax-answer-taxonomy='.length),
        '--tax-answer-taxonomy',
        TAX_ANSWER_TAXONOMIES,
        (v) => ((TAX_ANSWER_TAXONOMIES as readonly string[]).includes(v) ? v : undefined)
      );
      args.taxAnswerTaxonomies = parsed.values;
      args.invalidTaxonomyValues.push(...parsed.invalid);
      valueErrors.push(...formatInvalidLines(parsed.invalid));
    } else if (a.startsWith('--qa-topic=')) {
      const parsed = parseTaxonomyCsv(
        a.slice('--qa-topic='.length),
        '--qa-topic',
        QA_TOPICS,
        (v) => ((QA_TOPICS as readonly string[]).includes(v) ? v : undefined)
      );
      args.qaTopics = parsed.values as QaTopic[];
      args.invalidTaxonomyValues.push(...parsed.invalid);
      valueErrors.push(...formatInvalidLines(parsed.invalid));
    } else if (a.startsWith('--tsutatsu=')) {
      const value = a.slice('--tsutatsu='.length);
      if (TSUTATSU_NAMES.includes(value)) {
        args.tsutatsu = value;
      } else {
        // SPEC-NTA-CLI-BULK-DOWNLOAD-011: 略称（消基通）も使えない値
        valueErrors.push(
          `[houki-nta-mcp] --tsutatsu="${value}" は使えません。使える値: ${TSUTATSU_NAMES.join(', ')}`
        );
      }
    } else if (a.startsWith('--db-path=')) args.dbPath = a.slice('--db-path='.length);
  }
  if (valueErrors.length > 0) {
    args.argError = { kind: 'value', messages: valueErrors, showUsage: false };
    return args;
  }

  // 3. 組み合わせ（SPEC-NTA-CLI-ENTRY-007）
  if (argv.length > 0) {
    const combination = findCombinationError(argv);
    if (combination) args.argError = combination;
  }
  return args;
}

/** 一覧に無い税目の値を 1 件 1 行の文にする（formatInvalidTaxonomyValues の行） */
function formatInvalidLines(invalid: readonly InvalidTaxonomyValue[]): string[] {
  return formatInvalidTaxonomyValues(invalid)
    .split('\n')
    .filter((l) => l.length > 0);
}

const HELP_TEXT = `${PACKAGE_INFO.name} v${PACKAGE_INFO.version}

使い方:
  houki-nta-mcp                              MCP サーバを起動（既定）

まず試す（数分）:
  houki-nta-mcp --quickstart                 消費税法基本通達 1 本だけを投入（約 3〜5 分）。終わると、その通達に対して
                                             nta_search_tsutatsu / nta_get_tsutatsu が使える。--tsutatsu=<正式名> で別の通達にもできる
  ※ DB が無くても nta_get_tsutatsu / nta_get_qa / nta_get_tax_answer は国税庁サイトから直接取る（約 700ms）。取ったものは DB に入る。
    検索（nta_search_*）と nta_get_kaisei_tsutatsu / nta_get_jimu_unei / nta_get_bunshokaitou は DB が要る

種別を足す（必要なものだけ）:
  houki-nta-mcp --bulk-download              特定通達を 1 本投入（--tsutatsu=<正式名>。既定: 消費税法基本通達）
  houki-nta-mcp --bulk-download-all          基本通達 4 種（消基通/所基通/法基通/相基通。10〜15 分）
  houki-nta-mcp --bulk-download-kaisei       4 通達分の改正通達（5〜10 分）
  houki-nta-mcp --bulk-download-jimu-unei    事務運営指針（約 1 分）
  houki-nta-mcp --bulk-download-tax-answer   タックスアンサー（約 750 件 / 約 14 分。--tax-answer-taxonomy=shohi,shotoku で絞り込み可）
                                             --tax-answer-taxonomy の値: ${TAX_ANSWER_TAXONOMIES.join(', ')}
  houki-nta-mcp --bulk-download-qa           質疑応答事例（9 税目で計 2000+ 件 / 約 35 分。--qa-topic=shohi,shotoku で絞り込み推奨）
                                             --qa-topic の値: ${QA_TOPICS.join(', ')}
  houki-nta-mcp --bulk-download-bunshokaitou 文書回答事例（全税目で 30 分超。--bunsho-taxonomy=shotoku,hojin で絞り込み推奨）
                                             --bunsho-taxonomy の値: ${BUNSHO_MAIN_TAXONOMIES.join(', ')}（国税局の別表記 ${BUNSHO_TAXONOMY_ALIASES.join('・')} も可）

全部入り（約 100 分）:
  houki-nta-mcp --bulk-download-everything   上の 6 種別をすべて順に投入。開始前に種別ごとの目安を表示する。
                                             --bunsho-taxonomy / --tax-answer-taxonomy / --qa-topic で短縮可

保守:
  houki-nta-mcp --status                     DB の場所とそれを決めた設定（--db-path・環境変数・既定）、種別ごとの件数を表示。
                                             DB を作らず、移行もしない。同じフォルダーにほかの cache*.db があれば [WARN] を出す
  houki-nta-mcp --refresh-stale=<日数>       N 日より古い section を列挙（dry-run。ちょうど N 日前の section は含まない）
  houki-nta-mcp --refresh-stale=<日数> --apply  N 日より古い section の通達を実際に再 DL（差分更新）
  houki-nta-mcp --refresh-stale=<日数> --apply --refresh  同じ通達を、条件付き取得を使わずに取り直す
  houki-nta-mcp --health-check               6 大コンテンツ + 4 通達（計 9 種別）の代表 URL を canary fetch + parse 検証
  houki-nta-mcp --health-check --strict      fail があれば exit code 1、配信網に拒否された取得（blocked）だけなら exit code 2（CI 用）
  houki-nta-mcp --check-baseline-drift       /law/tsutatsu/menu.htm を正典として CANARY_TARGETS の世代移行を事前検知（Phase 5 Lv-3b）
  houki-nta-mcp --check-baseline-drift --strict  drift があれば exit code 1、menu.htm が配信網に拒否されたら exit code 2（CI 用）

その他:
  houki-nta-mcp --version                    バージョンを表示
  houki-nta-mcp --help                       このメッセージを表示

オプション:
  --tsutatsu=<正式名>     --quickstart / --bulk-download 用。投入する通達の正式名（基本通達 4 種の正式名。既定: 消費税法基本通達）
                          使える値: ${TSUTATSU_NAMES.join(', ')}
  --db-path=<path>        DB ファイルパスを上書き（既定: \${XDG_CACHE_HOME:-~/.cache}/houki-nta-mcp/cache.db）。
                          投入・--refresh-stale・--status で使う。MCP サーバーには渡せない（環境変数 HOUKI_NTA_DB_PATH を使う）
  --refresh               投入する通達の節と条項を消して取り直します。文書系は取り直した内容で置き換えます
                          （ほかの通達・ほかの種別の行と、索引から消えた文書の行は残ります）
  --apply                 --refresh-stale と組み合わせて実際の再 DL を実行
  --strict                --health-check / --check-baseline-drift と組み合わせて、fail（drift）があれば exit code 1。
                          国税庁サイトの配信網に拒否された取得だけのときは exit code 2

環境変数:
  HOUKI_NTA_DB_PATH       DB ファイルパス（--db-path と同等）
  XDG_CACHE_HOME          デフォルト DB の親ディレクトリ
  HOUKI_NTA_BASELINE_DIR  bulk download の記録と --health-check の baseline の置き場所
  HOUKI_NTA_FILES_DIR     nta_inspect_pdf_meta の save: true の保存先

終了コード:
  引数の誤りは終了コード 2、処理の失敗（DB を開けない、DB の版が合わないなど）は 1
`;

/**
 * Issue #25: 一覧に無い税目の値を stderr に書く文を作る。
 *
 * 打ち間違いをその場で気づけるように、使える値をすべて並べる。
 */
export function formatInvalidTaxonomyValues(invalid: readonly InvalidTaxonomyValue[]): string {
  return invalid
    .map((i) => {
      const aliases =
        i.aliases.length > 0 ? `（国税局の別表記 ${i.aliases.join('・')} も使えます）` : '';
      return `[houki-nta-mcp] ${i.flag}="${i.value}" は使えません。使える値: ${i.allowed.join(', ')}${aliases}\n`;
    })
    .join('');
}

/**
 * CLI モードのメイン関数。
 *
 * @returns CLI モードで処理した場合 true、MCP モードに進むべき場合 false
 */
export async function runCliIfRequested(argv: readonly string[]): Promise<boolean> {
  // 引数が無ければ MCP サーバーとして起動する（SPEC-NTA-CLI-ENTRY-001）
  if (argv.length === 0) return false;
  const args = parseArgs(argv);

  // v0.24.0（SPEC-NTA-CLI-ENTRY-006〜008）: 引数の誤りは、何もせずに文を出して終了コード 2。
  // DB を開かず、国税庁サイトに接続せず、MCP サーバーも起動しない
  if (args.argError) {
    process.stderr.write(args.argError.messages.map((m) => `${m}\n`).join(''));
    if (args.argError.showUsage) process.stdout.write(HELP_TEXT);
    process.exitCode = 2;
    return true;
  }

  if (args.help) {
    process.stdout.write(HELP_TEXT);
    return true;
  }
  if (args.version) {
    // SPEC-NTA-CLI-ENTRY-003: houki-egov-mcp と同じ `<パッケージ名> v<版>`（v0.23.x までは版の数字だけ）
    process.stdout.write(`${PACKAGE_INFO.name} v${PACKAGE_INFO.version}\n`);
    return true;
  }

  // SPEC-NTA-DB-SCHEMA-021: 投入のフラグは、国税庁サイトを取りに行く前に DB を確かめる。
  // 作る・移行する・版 1・2 を作り直すのはここ。新しい版・読めない版・開けない DB は何も変えずに終了コード 1
  const isIngest = argv.some((a) => {
    const action = actionOf(a);
    return action !== undefined && INGEST_ACTIONS.has(action);
  });
  if (isIngest && !prepareIngestDb(resolveDbLocation(args.dbPath))) return true;

  if (args.quickstart) {
    await runQuickstart(args);
    return true;
  }
  if (args.bulkDownloadEverything) {
    await runBulkDownloadEverything(args);
    return true;
  }
  if (args.bulkDownloadKaisei) {
    await runBulkDownloadKaisei(args);
    return true;
  }
  if (args.bulkDownloadJimuUnei) {
    await runBulkDownloadJimuUnei(args);
    return true;
  }
  if (args.bulkDownloadBunshokaitou) {
    await runBulkDownloadBunshokaitou(args);
    return true;
  }
  if (args.bulkDownloadTaxAnswer) {
    await runBulkDownloadTaxAnswer(args);
    return true;
  }
  if (args.bulkDownloadQa) {
    await runBulkDownloadQa(args);
    return true;
  }
  if (args.staleDays !== undefined) {
    await runRefreshStale(args, args.staleDays);
    return true;
  }
  if (args.status) {
    // v0.25.0（cli_status）: DB を読み取り専用で開き、作らず、移行もしない
    process.exitCode = runStatus(resolveDbLocation(args.dbPath), formatDbEntryError);
    return true;
  }
  if (args.bulkDownloadAll) {
    await runBulkDownloadAll(args);
    return true;
  }
  if (args.bulkDownload) {
    await runBulkDownload(args);
    return true;
  }
  if (args.healthCheck) {
    await runHealthCheckCli(args);
    return true;
  }
  if (args.checkBaselineDrift) {
    await runBaselineDriftCli(args);
    return true;
  }
  return false;
}

/**
 * SPEC-NTA-DB-SCHEMA-021: CLI の入口が DB を使えないときの文（標準エラー出力）。
 * `<DB の場所>` は各フラグが出す `DB: ` の行と同じ
 */
export function formatDbEntryError(state: DbState, location: DbLocation): string {
  const dbPath = location.path;
  // v0.25.0（SPEC-NTA-DB-SCHEMA-027）: 案内のコマンドは npx の形で、DB の場所の設定（--db-path・環境変数）を付ける。
  // v0.24.x までは `houki-nta-mcp --quickstart`
  const quickstart = guideCommand('--quickstart', location);
  switch (state.kind) {
    case 'too-old':
      return `[ERROR] DB の版 (${state.version}) は古く移行できないため使えません。${quickstart} などの投入のフラグを実行すると作り直します（取り込んだ中身は消えます）`;
    case 'too-new':
      return `[ERROR] DB の版 (${state.version}) がこの houki-nta-mcp の版 (${SCHEMA_VERSION}) より新しいため、DB を変更しません。houki-nta-mcp を新しい版に更新するか、--db-path（MCP サーバーでは HOUKI_NTA_DB_PATH）で別のファイルを指定してください`;
    case 'unreadable':
      return `[ERROR] DB の版を読めないため (schema_version: ${state.raw})、DB を変更しません。DB ファイル (${dbPath}) を消してから ${quickstart} などの投入のフラグを実行してください`;
    case 'unopenable':
      return `[ERROR] DB を開けません: ${state.message}`;
    default:
      return `[ERROR] DB がまだありません (${dbPath})。${quickstart} か --bulk-download-all で作ってください`;
  }
}

/**
 * 投入の前に DB を作る・移行する・作り直す（SPEC-NTA-DB-SCHEMA-021 の「投入」の列）。
 * 使えないときは文を出して終了コード 1 にし、false を返す
 */
function prepareIngestDb(location: DbLocation): boolean {
  try {
    const db = openIngestDb(location.path, (version) => {
      process.stderr.write(
        `  DB の版 (${version}) は移行できないため、作り直します（取り込んだ中身は消えます）\n`
      );
    });
    closeDb(db);
    return true;
  } catch (err) {
    if (err instanceof DbEntryError) {
      process.stderr.write(`${formatDbEntryError(err.state, location)}\n`);
      process.exitCode = 1;
      return false;
    }
    throw err;
  }
}

/**
 * Phase 5 Resilience Lv-3b: --check-baseline-drift CLI モード。
 *
 * `/law/tsutatsu/menu.htm` を「真の正典」として fetch し、
 * CANARY_TARGETS の各 baseline URL が menu に存在するか、
 * かつ新世代ディレクトリ (sozoku2, hyoka_new 等) が menu に出現していないかをチェックする。
 *
 * canary が落ちる**前に** baseline 更新を促せる早期検知レイヤ。
 */
async function runBaselineDriftCli(args: CliArgs): Promise<void> {
  process.stderr.write(`[drift-check] fetching /law/tsutatsu/menu.htm ...\n`);
  const result = await detectBaselineDrift();

  // SPEC-NTA-CLI-HEALTH-CHECK-010: menu.htm の取得が配信網に拒否されたら、判定せずに結果を出して終わる
  if (result.menuStatus === 'blocked') {
    process.stderr.write(
      `\n[drift-check] menu.htm の取得を国税庁サイトの配信網が拒否しました（HTTP 403）。判定していません (${(result.durationMs / 1000).toFixed(1)}s)\n`
    );
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    if (args.strict) {
      process.stderr.write(`\n[drift-check] --strict: menu.htm blocked by CDN → exit 2\n`);
      process.exitCode = 2;
    }
    return;
  }

  process.stderr.write(`\n[drift-check] ===== サマリ =====\n`);
  process.stderr.write(`  menu entries: ${result.menuEntryCount}\n`);
  for (const e of result.entries) {
    // v0.24.0（SPEC-NTA-CLI-HEALTH-CHECK-007）: 判定の対象外（not-applicable）は -
    const mark =
      e.status === 'ok'
        ? '✓'
        : e.status === 'generation-drift'
          ? '⚠'
          : e.status === 'not-applicable'
            ? '-'
            : '✗';
    process.stderr.write(`  ${mark} ${e.doc_type.padEnd(18)} ${e.label}\n`);
    process.stderr.write(`    → ${e.message}\n`);
    if (e.newerGenerations?.length) {
      process.stderr.write(`    newer: ${e.newerGenerations.join(', ')}\n`);
    }
  }
  // SPEC-NTA-CLI-HEALTH-CHECK-007: 分母は判定の対象の件数（entries から not-applicable を引いた数）
  const notApplicable = result.entries.filter((e) => e.status === 'not-applicable').length;
  const okCount = result.entries.filter((e) => e.status === 'ok').length;
  process.stderr.write(
    `\n[drift-check] ${okCount}/${result.entries.length - notApplicable} OK, drift=${result.driftCount}, 対象外=${notApplicable} (${(result.durationMs / 1000).toFixed(1)}s)\n`
  );

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

  if (args.strict && result.driftCount > 0) {
    process.stderr.write(
      `\n[drift-check] --strict: ${result.driftCount} drift detected → exit 1\n`
    );
    // v0.28.0: process.exit ではなく exitCode にして、標準出力の JSON を出し切ってから終わる
    process.exitCode = 1;
  }
}

/**
 * v0.4.0: すべての種別を一括 bulk DL
 * （通達本体 → 改正通達 → 事務運営指針 → 文書回答事例 → タックスアンサー → 質疑応答事例）。
 *
 * 所要時間の目安:
 *   - 通達本体 4 通達: 計 10-15 分
 *   - 改正通達: 約 5-10 分
 *   - 事務運営指針: 約 1 分
 *   - 文書回答事例: 約 30 分超（`--bunsho-taxonomy` で絞り込み推奨）
 *   - タックスアンサー: 約 14 分（`--tax-answer-taxonomy` で絞り込み可）
 *   - 質疑応答事例: 約 35 分（`--qa-topic` で絞り込み可）
 *   合計: 約 100 分（絞り込まない場合）
 *
 * 1 種別が失敗しても次の種別へ進む（fail-soft）。失敗した種別は DB に入らないので、
 * その種別の検索は DOC_NOT_FOUND を返す（v0.13.0 / Issue #23）。
 */
/**
 * Issue #35: 6 種別の件数と所要時間の目安。README「初回セットアップ」の表と同じ値を持つ。
 * 全部入りを始める前に出し、何が何分かかるかを実行前に分かるようにする。
 */
interface BulkEstimate {
  readonly label: string;
  readonly count: string;
  readonly minutes: string;
}

const BULK_ESTIMATES: readonly BulkEstimate[] = [
  { label: '通達本体（4 通達）', count: '約 2,800 節', minutes: '10〜15 分' },
  { label: '改正通達', count: '約 125 件', minutes: '5〜10 分' },
  { label: '事務運営指針', count: '約 32 件', minutes: '約 1 分' },
  { label: '文書回答事例', count: '数百〜2,000 件超', minutes: '30 分超（税目で絞ると短い）' },
  { label: 'タックスアンサー', count: '約 750 件', minutes: '約 14 分' },
  { label: '質疑応答事例', count: '約 1,840 件', minutes: '約 35 分' },
];

/** Issue #35: 目安表を stderr 用の文字列にする（`--bulk-download-everything` の開始時に出す） */
export function formatBulkEstimates(): string {
  const rows = BULK_ESTIMATES.map((e) => `  - ${e.label}: ${e.count}、${e.minutes}`);
  return [
    '[bulk-download-everything] 目安（合計 約 100 分。--bunsho-taxonomy / --tax-answer-taxonomy / --qa-topic で税目を絞ると短くなります）:',
    ...rows,
    '[bulk-download-everything] 数分で試したいだけなら --quickstart（消費税法基本通達 1 本、約 3〜5 分）を先に使ってください',
    '',
  ].join('\n');
}

/**
 * Issue #35: まず数分で試すための入口。
 *
 * 指定した通達 1 本（既定: 消費税法基本通達）だけを DB に入れる。全部入り（`--bulk-download-everything`）は
 * 6 種別で約 100 分かかり、初めて入れた人がそこで止まっていた。1 本なら約 3〜5 分で、
 * その通達に対する nta_search_tsutatsu / nta_get_tsutatsu が動く。
 *
 * 中身は `--bulk-download` と同じ。違いは、実行前に何を入れるかを出し、終わったあとに次の一手を出すこと。
 */
async function runQuickstart(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  process.stderr.write(
    [
      `[quickstart] まず ${args.tsutatsu} 1 本だけを投入します（約 3〜5 分）`,
      `[quickstart] DB: ${dbPath}`,
      '[quickstart] 終わると、この通達に対して nta_search_tsutatsu と nta_get_tsutatsu が使えます',
      '[quickstart] ほかの種別はあとから足せます（--help の「種別を足す」を参照）',
      '',
    ].join('\n')
  );
  await runBulkDownload(args);
  process.stderr.write(
    [
      '',
      '[quickstart] 完了しました。次に試すこと:',
      '  - Claude から:        nta_search_tsutatsu { "keyword": "インボイス" }',
      '  - 別の通達を足す:     houki-nta-mcp --bulk-download --tsutatsu=所得税基本通達',
      '  - 基本通達 4 種:      houki-nta-mcp --bulk-download-all（10〜15 分）',
      '  - 全部入り:           houki-nta-mcp --bulk-download-everything（約 100 分）',
      '',
    ].join('\n')
  );
}

async function runBulkDownloadEverything(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  process.stderr.write(`[bulk-download-everything] DB: ${dbPath}\n`);
  process.stderr.write(formatBulkEstimates());
  process.stderr.write(
    `[bulk-download-everything] 順次実行: 通達本体 → 改正通達 → 事務運営指針 → 文書回答事例 → タックスアンサー → 質疑応答事例\n`
  );
  if (args.bunshoTaxonomies?.length) {
    process.stderr.write(
      `[bulk-download-everything] bunshokaitou は ${args.bunshoTaxonomies.join(', ')} に絞り込み\n`
    );
  } else {
    process.stderr.write(
      `[bulk-download-everything] bunshokaitou は全税目（30 分超）。短時間で済ませたい場合は --bunsho-taxonomy=shotoku 等で絞り込んでください\n`
    );
  }

  // 6 種別を順番に実行（fail-soft、各種別が失敗しても次に進む）
  process.stderr.write('\n[bulk-download-everything] (1/6) ===== 通達本体 =====\n');
  try {
    await runBulkDownloadAll(args);
  } catch (err) {
    process.stderr.write(
      `[bulk-download-everything] (1/6) 通達本体 失敗: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }

  process.stderr.write('\n[bulk-download-everything] (2/6) ===== 改正通達 =====\n');
  try {
    await runBulkDownloadKaisei(args);
  } catch (err) {
    process.stderr.write(
      `[bulk-download-everything] (2/6) 改正通達 失敗: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }

  process.stderr.write('\n[bulk-download-everything] (3/6) ===== 事務運営指針 =====\n');
  try {
    await runBulkDownloadJimuUnei(args);
  } catch (err) {
    process.stderr.write(
      `[bulk-download-everything] (3/6) 事務運営指針 失敗: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }

  process.stderr.write('\n[bulk-download-everything] (4/6) ===== 文書回答事例 =====\n');
  try {
    await runBulkDownloadBunshokaitou(args);
  } catch (err) {
    process.stderr.write(
      `[bulk-download-everything] (4/6) 文書回答事例 失敗: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }

  process.stderr.write('\n[bulk-download-everything] (5/6) ===== タックスアンサー =====\n');
  try {
    await runBulkDownloadTaxAnswer(args);
  } catch (err) {
    process.stderr.write(
      `[bulk-download-everything] (5/6) タックスアンサー 失敗: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }

  process.stderr.write('\n[bulk-download-everything] (6/6) ===== 質疑応答事例 =====\n');
  try {
    await runBulkDownloadQa(args);
  } catch (err) {
    process.stderr.write(
      `[bulk-download-everything] (6/6) 質疑応答事例 失敗: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }

  process.stderr.write('\n[bulk-download-everything] 全 6 種別の処理を完了しました\n');
}

/** Phase 3c: タックスアンサーを bulk DL（索引 → 個別） */
async function runBulkDownloadTaxAnswer(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  process.stderr.write(`[bulk-download-tax-answer] DB: ${dbPath}\n`);
  if (args.taxAnswerTaxonomies?.length) {
    process.stderr.write(
      `[bulk-download-tax-answer] taxonomies: ${args.taxAnswerTaxonomies.join(', ')}\n`
    );
  }
  const db = openDb(dbPath);
  try {
    const result = await bulkDownloadTaxAnswer(db, {
      forceReload: args.refresh,
      taxonomies: args.taxAnswerTaxonomies,
      onProgress: (p) => {
        if (p.current && p.total) process.stderr.write(`  ${p.message}\n`);
        else process.stderr.write(`[${p.phase}] ${p.message}\n`);
      },
      // v0.26.0（#145、SPEC-NTA-CLI-BULK-DOWNLOAD-014）: 索引を保存できなくても記事の取り込みを続け、[WARN] の行を出す。
      // 終了コードは保存できたときと同じ（process.exitCode は設定しない）。<DB の場所> は上の DB: の行と同じ値
      onIndexSaveError: (err) => {
        const message = err.cause instanceof Error ? err.cause.message : String(err.cause);
        process.stderr.write(
          `[WARN] タックスアンサーの索引を DB に保存できませんでした（表: ${err.table}、DB: ${dbPath}）: ${message}。記事の取り込みは続けます\n`
        );
      },
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    closeDb(db);
  }
}

/** Phase 3c: 質疑応答事例を bulk DL（9 税目分） */
async function runBulkDownloadQa(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  process.stderr.write(`[bulk-download-qa] DB: ${dbPath}\n`);
  if (args.qaTopics?.length) {
    process.stderr.write(`[bulk-download-qa] topics: ${args.qaTopics.join(', ')}\n`);
  }
  const db = openDb(dbPath);
  try {
    const result = await bulkDownloadQa(db, {
      forceReload: args.refresh,
      topics: args.qaTopics,
      onProgress: (p) => {
        if (p.current && p.total) process.stderr.write(`  ${p.message}\n`);
        else process.stderr.write(`[${p.phase}] ${p.message}\n`);
      },
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    closeDb(db);
  }
}

/**
 * Phase 3b alpha.3: 文書回答事例を 3 階層 (メイン索引 → 税目別 → 個別) で bulk DL する。
 */
async function runBulkDownloadBunshokaitou(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  process.stderr.write(`[bulk-download-bunshokaitou] DB: ${dbPath}\n`);
  if (args.bunshoTaxonomies?.length) {
    process.stderr.write(
      `[bulk-download-bunshokaitou] taxonomies 絞り込み: ${args.bunshoTaxonomies.join(', ')}\n`
    );
  }
  const db = openDb(dbPath);
  try {
    const result = await bulkDownloadBunshokaitou(db, {
      forceReload: args.refresh,
      taxonomies: args.bunshoTaxonomies,
      onProgress: (p) => {
        if (p.current && p.total) {
          process.stderr.write(`  ${p.message}\n`);
        } else {
          process.stderr.write(`[${p.phase}] ${p.message}\n`);
        }
      },
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    closeDb(db);
  }
}

/**
 * Phase 3b alpha.2: 事務運営指針索引から個別ページを順次 bulk DL する。
 */
async function runBulkDownloadJimuUnei(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  process.stderr.write(`[bulk-download-jimu-unei] DB: ${dbPath}\n`);
  const db = openDb(dbPath);
  try {
    const result = await bulkDownloadJimuUnei(db, {
      forceReload: args.refresh,
      onProgress: (p) => {
        if (p.current && p.total) {
          process.stderr.write(`  ${p.message}\n`);
        } else {
          process.stderr.write(`[${p.phase}] ${p.message}\n`);
        }
      },
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    closeDb(db);
  }
}

/**
 * Phase 3b: 4 通達分の改正通達索引を順次 bulk DL する。
 * 1 通達が失敗しても次に進む（fail-soft）。
 */
async function runBulkDownloadKaisei(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  const targets = Object.entries(KAISEI_INDEX_URLS);
  process.stderr.write(`[bulk-download-kaisei] DB: ${dbPath}\n`);
  process.stderr.write(
    `[bulk-download-kaisei] targets (${targets.length}): ${targets.map(([n]) => n).join(' / ')}\n`
  );

  const db = openDb(dbPath);
  const summary: Array<{ formalName: string; status: 'ok' | 'error'; detail: string }> = [];
  // Phase 5 Resilience: kaisei は 4 通達分を 1 baseline にまとめるため、ループ前後で snapshot
  let totalEntriesAll = 0;
  let documentsFailedAll = 0;
  const startMsAll = Date.now();
  const ranAtAll = new Date().toISOString();
  const beforeSnapshot: Map<string, DocSnapshot> = snapshotDocumentTable(db, 'kaisei');
  // Issue #30: 4 通達分の索引 URL をためる。1 つでも失敗した実行では判定しない
  const indexedUrls = new Set<string>();
  let indexFailures = 0;
  try {
    for (const [formalName, indexUrl] of targets) {
      process.stderr.write(`\n[bulk-download-kaisei] ===== ${formalName} =====\n`);
      try {
        const result = await bulkDownloadKaisei(db, {
          forceReload: args.refresh,
          indexUrl,
          onProgress: (p) => {
            if (p.current && p.total) {
              process.stderr.write(`  ${p.message}\n`);
            } else {
              process.stderr.write(`[${p.phase}] ${p.message}\n`);
            }
          },
        });
        totalEntriesAll += result.totalEntries;
        documentsFailedAll += result.documentsFailed;
        for (const u of result.indexedUrls) indexedUrls.add(u);
        summary.push({
          formalName,
          status: 'ok',
          detail: `${result.documentsFetched}/${result.totalEntries} docs, ${(result.durationMs / 1000).toFixed(1)}s`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        process.stderr.write(`[bulk-download-kaisei] ${formalName} 失敗: ${msg}\n`);
        indexFailures++;
        summary.push({ formalName, status: 'error', detail: msg });
      }
    }
    process.stderr.write(`\n[bulk-download-kaisei] ===== サマリ =====\n`);
    for (const s of summary) {
      const mark = s.status === 'ok' ? '✓' : '✗';
      process.stderr.write(`  ${mark} ${s.formalName}: ${s.detail}\n`);
    }

    // Phase 5 Resilience: kaisei は CLI ラッパーで 1 baseline にまとめる
    const afterSnapshot = snapshotDocumentTable(db, 'kaisei');
    const finishedAtAll = new Date().toISOString();
    // Issue #30: 索引から消えた文書に印を付け直す（4 通達の索引をすべて取れたときだけ）
    const orphanCounts =
      indexFailures === 0
        ? markAndCount(db, 'kaisei', {
            indexUrls: indexedUrls,
            runStartedAt: ranAtAll,
            ranAt: finishedAtAll,
          })
        : undefined;
    const aggregation = computeBulkAggregation({
      before: beforeSnapshot,
      after: afterSnapshot,
      totalEntries: totalEntriesAll,
      documentsFailed: documentsFailedAll,
      durationMs: Date.now() - startMsAll,
      ranAt: ranAtAll,
      ...(orphanCounts ? { orphanCounts } : {}),
    });
    const evaluation = recordBulkRun('kaisei', aggregation);
    if (evaluation.warn) {
      process.stderr.write(`\n[bulk-download-kaisei] ⚠ health warning:\n`);
      for (const r of evaluation.reasons) process.stderr.write(`  - ${r}\n`);
    }

    process.stdout.write(
      `${JSON.stringify({ summary, aggregation, health: evaluation }, null, 2)}\n`
    );
  } finally {
    closeDb(db);
  }
}

/**
 * fetched_at が `staleDays` 日より古い section を列挙し、`--apply` 指定時は
 * 該当通達を再 bulk DL する（個別 section だけの再 DL ではなく、その通達全体）。
 *
 * dry-run 時は何が古いかを JSON で stdout に出すのみで DB は変更しない。
 */
async function runRefreshStale(args: CliArgs, staleDays: number): Promise<void> {
  const location = resolveDbLocation(args.dbPath);
  const dbPath = location.path;
  process.stderr.write(`[refresh-stale] DB: ${dbPath} (${staleDays} 日より古い section を対象)\n`);

  // SPEC-NTA-DB-SCHEMA-021: 一覧・取り直しは DB を作らない。版 3〜11 は移行してから使う
  let opened: ReturnType<typeof openExistingDb>;
  try {
    opened = openExistingDb(dbPath);
  } catch (err) {
    if (err instanceof DbEntryError) {
      process.stderr.write(`${formatDbEntryError(err.state, location)}\n`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  if (!opened) {
    if (args.refreshStale) {
      process.stderr.write(`${formatDbEntryError({ kind: 'missing' }, location)}\n`);
      process.exitCode = 1;
    } else {
      process.stderr.write(
        `[refresh-stale] DB がまだありません (${dbPath})。${guideCommand('--quickstart', location)} か --bulk-download-all で作ってください\n`
      );
      process.stdout.write('[]\n');
    }
    return;
  }
  const db = opened;
  try {
    const stale = findStaleSections(db, staleDays);
    process.stderr.write(`[refresh-stale] 該当: ${stale.length} sections\n`);

    if (!args.refreshStale) {
      // dry-run: 一覧 JSON を返すだけ
      process.stdout.write(`${JSON.stringify(stale, null, 2)}\n`);
      process.stderr.write(`[refresh-stale] dry-run（--apply で再 DL を実行）\n`);
      return;
    }

    // --apply 指定時: 該当通達を再 bulk DL（重複排除）
    const formalNames = Array.from(new Set(stale.map((s) => s.formalName)));
    process.stderr.write(`[refresh-stale] 再 DL 対象通達: ${formalNames.join(' / ')}\n`);
    const summary: Array<{ formalName: string; status: 'ok' | 'error'; detail: string }> = [];
    for (const formalName of formalNames) {
      try {
        const result = await bulkDownloadTsutatsu(db, {
          formalName,
          abbr: deriveAbbr(formalName),
          // v0.24.0（SPEC-NTA-CLI-REFRESH-007、#109）: --apply --refresh は条件付き取得を使わずに取り直す
          forceReload: args.refresh,
          onProgress: (p) => {
            if (p.current && p.total) {
              process.stderr.write(`  ${p.message}\n`);
            } else {
              process.stderr.write(`[${p.phase}] ${p.message}\n`);
            }
          },
        });
        summary.push({
          formalName,
          status: 'ok',
          detail: `${result.sectionsFetched}/${result.sections} 節, ${result.clauses} clauses, ${(result.durationMs / 1000).toFixed(1)}s`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        summary.push({ formalName, status: 'error', detail: msg });
      }
    }
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } finally {
    closeDb(db);
  }
}

/**
 * すべての登録済み通達を順次 bulk DL する。
 * 1 通達が失敗しても次に進む（fail-soft）。最後に通達ごとのサマリを出力。
 */
async function runBulkDownloadAll(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  const targets = Object.keys(TSUTATSU_URL_ROOTS);
  process.stderr.write(`[bulk-download-all] DB: ${dbPath}\n`);
  process.stderr.write(`[bulk-download-all] targets (${targets.length}): ${targets.join(' / ')}\n`);

  const db = openDb(dbPath);
  const summary: Array<{ formalName: string; status: 'ok' | 'error'; detail: string }> = [];
  try {
    for (const formalName of targets) {
      process.stderr.write(`\n[bulk-download-all] ===== ${formalName} =====\n`);
      try {
        const result = await bulkDownloadTsutatsu(db, {
          formalName,
          abbr: deriveAbbr(formalName),
          forceReload: args.refresh,
          onProgress: (p) => {
            if (p.current && p.total) {
              process.stderr.write(`  ${p.message}\n`);
            } else {
              process.stderr.write(`[${p.phase}] ${p.message}\n`);
            }
          },
        });
        summary.push({
          formalName,
          status: 'ok',
          detail: `${result.sectionsFetched}/${result.sections} 節, ${result.clauses} clauses, ${(result.durationMs / 1000).toFixed(1)}s`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        process.stderr.write(`[bulk-download-all] ${formalName} 失敗: ${msg}\n`);
        summary.push({ formalName, status: 'error', detail: msg });
      }
    }

    process.stderr.write(`\n[bulk-download-all] ===== サマリ =====\n`);
    for (const s of summary) {
      const mark = s.status === 'ok' ? '✓' : '✗';
      process.stderr.write(`  ${mark} ${s.formalName}: ${s.detail}\n`);
    }
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } finally {
    closeDb(db);
  }
}

async function runBulkDownload(args: CliArgs): Promise<void> {
  const dbPath = args.dbPath ?? defaultDbPath();
  process.stderr.write(`[bulk-download] DB: ${dbPath}\n`);
  process.stderr.write(`[bulk-download] target: ${args.tsutatsu}\n`);

  const db = openDb(dbPath);
  try {
    const result = await bulkDownloadTsutatsu(db, {
      formalName: args.tsutatsu,
      abbr: deriveAbbr(args.tsutatsu),
      forceReload: args.refresh,
      onProgress: (p) => {
        if (p.current && p.total) {
          process.stderr.write(`  ${p.message}\n`);
        } else {
          process.stderr.write(`[${p.phase}] ${p.message}\n`);
        }
      },
    });

    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    closeDb(db);
  }
}

/**
 * Phase 5 Resilience: --health-check CLI モード。
 *
 * 6 大コンテンツ + 4 通達 = 9 種別の代表 URL を canary fetch + parse 検証する。
 * 結果を JSON で stdout に出力。`--strict` 指定時は fail があれば exit code 1、
 * 配信網に拒否された取得（blocked）だけなら exit code 2（v0.28.0、SPEC-NTA-CLI-HEALTH-CHECK-009）。
 *
 * 加えて、各 baseline ファイルの「最終 bulk DL からの経過日数」も併記して
 * 運用者が「再 bulk DL が必要か」を判断できるようにする。
 */
async function runHealthCheckCli(args: CliArgs): Promise<void> {
  process.stderr.write(`[health-check] starting canary fetch for 9 targets...\n`);

  const result = await runHealthCheck({
    onProgress: (msg) => process.stderr.write(`  ${msg}\n`),
  });

  process.stderr.write(`\n[health-check] ===== サマリ =====\n`);
  for (const r of result.results) {
    // SPEC-NTA-CLI-HEALTH-CHECK-009: 配信網に拒否された代表ページは ⊘
    const mark = r.status === 'ok' ? '✓' : r.status === 'blocked' ? '⊘' : '✗';
    const errPart = r.error ? `  err: ${r.error}` : '';
    process.stderr.write(
      `  ${mark} ${r.doc_type.padEnd(18)} ${r.label}  (${r.fetchMs}ms)${errPart}\n`
    );
  }
  process.stderr.write(
    `\n[health-check] ${result.ok}/${result.results.length} OK, fail=${result.fail}, blocked=${result.blocked} (${(result.durationMs / 1000).toFixed(1)}s)\n`
  );

  // baseline staleness 情報も付ける
  const baselineStaleness: Record<string, { lastRun: string | null; daysAgo: number | null }> = {};
  const docTypes = [
    'kaisei',
    'jimu-unei',
    'bunshokaitou',
    'tax-answer',
    'qa-jirei',
    'tsutatsu-shohi',
    'tsutatsu-shotoku',
    'tsutatsu-hojin',
    'tsutatsu-sozoku',
  ] as const;
  const now = Date.now();
  for (const dt of docTypes) {
    const baseline = loadBaseline(dt);
    if (baseline.history.length === 0) {
      baselineStaleness[dt] = { lastRun: null, daysAgo: null };
    } else {
      const last = baseline.history[baseline.history.length - 1];
      const lastTs = last ? Date.parse(last.ranAt) : NaN;
      const daysAgo = Number.isFinite(lastTs)
        ? Math.floor((now - lastTs) / (1000 * 60 * 60 * 24))
        : null;
      baselineStaleness[dt] = {
        lastRun: last?.ranAt ?? null,
        daysAgo,
      };
    }
  }

  process.stdout.write(`${JSON.stringify({ ...result, baselineStaleness }, null, 2)}\n`);

  // --strict 指定時: fail があれば exit code 1、fail が無く拒否（blocked）だけなら exit code 2（SPEC-NTA-CLI-HEALTH-CHECK-009）。
  // v0.28.0: process.exit ではなく exitCode にして、標準出力の JSON を出し切ってから終わる
  if (!args.strict) return;
  if (result.fail > 0) {
    process.stderr.write(`\n[health-check] --strict: ${result.fail} canary failed → exit 1\n`);
    process.exitCode = 1;
  } else if (result.blocked > 0) {
    process.stderr.write(
      `\n[health-check] --strict: ${result.blocked} canary blocked by CDN → exit 2\n`
    );
    process.exitCode = 2;
  }
}

/** formal_name → 略称 の簡易マッピング（DB 記録用、houki-abbreviations 経由でも引けるが軽量化） */
function deriveAbbr(formalName: string): string {
  const map: Record<string, string> = {
    消費税法基本通達: '消基通',
    所得税基本通達: '所基通',
    法人税基本通達: '法基通',
    相続税法基本通達: '相基通',
    国税通則法基本通達: '通基通',
    国税徴収法基本通達: '徴基通',
    租税特別措置法関係通達: '措通',
    印紙税法基本通達: '印基通',
  };
  return map[formalName] ?? formalName;
}
