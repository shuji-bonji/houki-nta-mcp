# RESILIENCE — 国税庁 HP の構造変更に対する設計

houki-nta-mcp はスクレイピング主体の MCP server なので、データ源（国税庁 HP）の HTML 構造変更によって突然 bulk DL や parse が壊れるリスクが常にある。本ドキュメントは、その**検知・可視化・回復**の設計方針を整理する。

> **対象範囲**: v0.6.0 で実装する内容と、v0.7+ に先送りする内容の線引きを明示。

## 1. Background

スクレイピング系 MCP の最大のリスクは **silent failure**。
取得そのものが失敗するなら CI で気づけるが、過去のデータが DB に残っているために「動いているように見えるが、実際は最新が取れていない」状態になると、利用者は最大の被害（古い情報で判断する）を受けたまま気づかない。

houki-nta-mcp は v0.5.0 時点で全件 bulk DL **2,710 件 / 51 分 / fail rate 0%** という極めてクリーンな baseline を取得済。これを基準として、ここからの逸脱を Resilience の signal として活用する。

## 2. Threat model

国税庁 HP の構造変更は、影響範囲ごとに 3 通りに分類できる:

```mermaid
graph TB
  T[HTML 構造変更] --> R{影響範囲}
  R --> R1[全件失敗<br/>= bulk DL fail rate 100%]:::easy
  R --> R2[部分失敗<br/>= 一部 selector miss]:::hard
  R --> R3[無症状<br/>= 取得成功するが内容が変質]:::worst

  R1 --> D1[fail rate threshold で<br/>即時検知可能]:::ok
  R2 --> D2[count baseline 比較で<br/>差分から検知]:::ok
  R3 --> D3[content_hash diff の<br/>急増から検知]:::warn

  classDef easy fill:#d4edda,stroke:#28a745
  classDef hard fill:#fff3cd,stroke:#ffc107
  classDef worst fill:#f8d7da,stroke:#dc3545
  classDef ok fill:#d4edda,stroke:#28a745
  classDef warn fill:#fff3cd,stroke:#ffc107
```

最も恐ろしいのは「無症状」のケース。selector がたまたま別の場所にマッチして、似て非なる内容を DB に書き込んでしまう状態。これは **bulk DL 全件の content_hash がほぼ一斉に変化する** という signal で検知できる。

## 3. 5-layer framework

Resilience は 5 つの責務レイヤーに分けて設計する:

```mermaid
graph TB
  subgraph layers["5 層フレームワーク"]
    direction TB
    L1[① 検知層 Detection<br/>= 何が壊れたか分かる]
    L2[② 可視化層 Visibility<br/>= レスポンスから状態が見える]
    L3[③ 通知層 Notification<br/>= 管理者に届く]
    L4[④ 回復層 Recovery<br/>= 自動修復 or fallback]
    L5[⑤ 代替源層 Alternative sources<br/>= 別データ源と突合]
  end

  L1 --> L2 --> L3
  L1 -.->|失敗時| L4
  L1 -.->|critical 時| L5
```

### 各層の優先順位

| 層       | 優先度 | 理由                                 | v0.6.0 で対応? |
| -------- | ------ | ------------------------------------ | -------------- |
| ① 検知   | 必須   | 検知できなければ何も始まらない       | ✅             |
| ② 可視化 | 必須   | LLM/利用者がレスポンスから判断できる | ✅             |
| ③ 通知   | 中     | cron + 手動でも代替可能              | △（CI のみ）   |
| ④ 回復   | 低     | 問題が具体化してから設計             | ❌             |
| ⑤ 代替源 | 低     | family が揃ってから                  | ❌             |

## 4. Passive vs Active 検知の分類

検知は「**MCP 利用時に副次的に得る情報（passive）**」と「**外部に通信して能動的に確認（active）**」に分けて設計する。レスポンスへの影響を避けるための重要な分類。

```mermaid
graph TB
  subgraph passive["Passive 検知（受動）<br/>MCP tool 呼び出しの中で実施可能 / レスポンス影響 < 1ms"]
    direction TB
    P1[fetched_at から staleness 判定]
    P2[live fallback 発生率の集計]
    P3[search ヒット 0 件率の集計]
    P4[DB 件数の単純カウント]
  end

  subgraph active["Active 検知（能動）<br/>外部通信・全データスキャン / レスポンスに直接組み込まない"]
    direction TB
    A1[canary URL の fetch + parse]
    A2[bulk DL 時の count baseline 比較]
    A3[content_hash diff 集計]
    A4[全件再 fetch でドリフト検出]
  end

  passive --> R1[tool response に埋め込む]:::ok
  active --> R2[bulk DL 時 / --health-check / CI cron]:::ok

  classDef ok fill:#d4edda,stroke:#28a745
```

## 5. Detection design (Active 検知)

Active 検知は 3 つのトリガーで起動する:

```mermaid
graph LR
  subgraph trigger["起動トリガー"]
    T1[bulk-download-* 実行時<br/>= 自動]
    T2[--health-check CLI<br/>= 管理者が手動]
    T3[GitHub Actions weekly cron<br/>= 自動定期]
  end

  T1 --> M1[count baseline 比較]
  T1 --> M2[fail rate 計測]
  T1 --> M3[content_hash diff 集計]

  T2 --> M4[canary URL fetch + parse]
  T2 --> M5[全項目の health summary]

  T3 --> M4
  T3 --> M6[GitHub Issues 自動作成<br/>v0.7+]
```

### 5.1 Bulk DL 時の自動記録（baseline 永続化）

bulk-downloader 実行時に **doc_type ごとに分離した baseline ファイル**を永続化する。
パス: `~/.cache/houki-nta-mcp/baseline-{doc_type}.json`

例: `baseline-qa-jirei.json`、`baseline-tax-answer.json`、`baseline-kaisei.json`、…

直近 12 回（≒ 月 1 bulk DL × 1 年分）をローテーション保持。

```json
{
  "doc_type": "qa-jirei",
  "history": [
    {
      "ranAt": "2026-05-04T00:00:00Z",
      "totalEntries": 1841,
      "documentsFetched": 1841,
      "documentsFailed": 0,
      "newDocs": 0,
      "updatedDocs": 0,
      "orphanedDocs": 0,
      "movedDocs": 0,
      "failRate": 0,
      "durationMs": 2087000
    }
  ]
}
```

### 5.2 集計指標（4 パターン検知）

国税庁 HP の 4 つの変更パターンを検知するため、bulk DL 時に以下を集計する:

| 指標              | 意味                                                           | 検知できる変更パターン          |
| ----------------- | -------------------------------------------------------------- | ------------------------------- |
| `newDocs`         | 索引にある doc_id で DB に無いもの → INSERT した件数           | **新規追加**（新通達公布等）    |
| `updatedDocs`     | 既存 doc_id で content_hash が前回と違うもの → UPDATE した件数 | **既存更新**（通達改正等）      |
| `orphanedDocs`    | DB にあるが索引から消えた doc_id の件数（DELETE せず保持）     | **既存削除**（通達廃止等）      |
| `movedDocs`       | orphaned + 同タイトル new がペアで存在する推定件数             | **既存移動**（URL 変更等）      |
| `documentsFailed` | parse / fetch に失敗した件数                                   | **構造変更**（HTML 構造変化等） |

### 5.3 二重 threshold（絶対数 × 比率）

`fail rate` 単独では doc_type サイズに応じて感度が偏る（小さい種別は過敏 / 大きい種別は鈍感）ので、**絶対数 AND 比率の両方を満たした時に警告** する設計。

```typescript
// 概念
function shouldWarn(failedCount: number, totalCount: number, doc_type: DocType): boolean {
  const minAbs = THRESHOLDS[doc_type].MIN_ABS;
  const minRate = THRESHOLDS[doc_type].MIN_RATE; // 共通 0.01 = 1%
  return failedCount >= minAbs && failedCount / totalCount >= minRate;
}
```

種別ごとの `MIN_ABS`（v0.5.0 ベンチマーク fail rate 0% を基準に決定）:

| 種別                     | サイズ        | MIN_ABS | MIN_RATE | 発火条件                      |
| ------------------------ | ------------- | ------- | -------- | ----------------------------- |
| `kaisei`                 | 125           | 3       | 1%       | 3 件失敗 + 比率 1% 以上で発火 |
| `jimu-unei`              | 32            | 2       | 1%       | 2 件失敗で発火（小規模）      |
| `bunshokaitou`           | 152           | 3       | 1%       | 3 件失敗で発火                |
| `tax-answer`             | 744           | 5       | 1%       | 5 件失敗で発火                |
| `qa-jirei`               | 1841          | 10      | 1%       | 10 件失敗で発火               |
| `tsutatsu`（4 通達合計） | 〜数千 clause | 30      | 1%       | 30 clause 失敗で発火          |

### 5.4 count drift threshold

`totalEntries`（索引から得た件数）が baseline 履歴の中央値から **±20% 以上ズレ** たら警告。

例: qa-jirei の baseline 中央値 1,841 件に対し、新規 bulk DL で 1,200 件しか取れなかった（35% 減）場合 → 警告 + exit code 非ゼロ。

### 5.5 構造変質の検知（無症状ケース）

bulk DL 全件のうち **updatedDocs 比率が 50% を超えた**場合は「無症状の構造変質」を疑う signal として警告。通常の通達改正で content_hash が一斉に変わることはあり得ない（個別改正が多い）ため。

### 5.6 `--health-check` CLI（v0.6.0 で実装）

オンデマンド診断コマンド。各 doc_type の代表 URL を 1 件ずつライブ fetch して parser 互換性を確認する。

```bash
houki-nta-mcp --health-check
```

出力例（v0.28.0。標準エラー出力のサマリ。9 件のうち 2 件が国税庁サイトの配信網に拒否されたとき）:

```
[health-check] ===== サマリ =====
  ✓ tsutatsu-shohi     消基通 第1章 第4節  (234ms)
  ⊘ tsutatsu-shotoku   所基通 2-4  (41ms)  err: fetch: HTTP 403 Forbidden（国税庁サイトの配信網が要求を拒否しました）
  ...
  ✓ qa-jirei           質疑応答事例 shohi/02/19  (224ms)

[health-check] 7/9 OK, fail=0, blocked=2 (10.4s)

[health-check] --strict: 2 canary blocked by CDN → exit 2
```

標準出力には `ranAt`・`durationMs`・`results`・`ok`・`fail`・`blocked` と、種別ごとの baseline の最終実行（`baselineStaleness`）を JSON で出す。

#### 配信網に拒否された取得（v0.28.0、#167）

国税庁サイトは CloudFront を通して配信されている。2026-12-14 から、GitHub Actions の実行環境の IP の一部が配信網に拒否され（HTTP 403）、Canary がサイトの変化と関係なく落ちるようになった。v0.28.0 から、HTTP 403 で応答の `server` が `CloudFront` のときを「配信網に拒否された取得」として、サイトの変化（`fail`）と分けて扱う（SPEC-NTA-CLI-HEALTH-CHECK-008〜010）。

- `--health-check`: 拒否された代表ページは `status: "blocked"` になり、解析しない。根拠として応答のヘッダー `server`・`x-cache`・`x-amz-cf-id` を `blocked`（`server`・`xCache`・`cfId`）に残す
- `--check-baseline-drift`: menu.htm の取得が拒否されたら、判定せずに `menuStatus: "blocked"` を出して終わる
- `server` が `CloudFront` でない 403（元のサーバーが返した 403）は、今までどおり取得の失敗（`fail`、menu.htm なら例外）

`--strict` の終了コードは次のとおり。

| コマンド | 終了コード 1 | 終了コード 2 |
| --- | --- | --- |
| `--health-check --strict` | `fail` が 1 件以上（サイトの変化の疑い） | `fail` が 0 で `blocked` が 1 件以上 |
| `--check-baseline-drift --strict` | `driftCount` が 1 以上 | menu.htm の取得が拒否された |

`--strict` が無ければ、どちらも終了コード 0（menu.htm がほかの理由で取れないときの `--check-baseline-drift` は、今までどおり例外で終了コード 1）。

### 5.7 CI canary 拡充

既存の Phase 1c で導入した canary integration test を 6 種別に拡張。週次 cron で実行し、失敗時に GitHub Issues 自動作成（v0.7+ で対応）。

```yaml
# .github/workflows/canary.yml （概念。実物は 5.11）
on:
  schedule: [cron: '0 1 * * 1'] # 毎週月曜 UTC 01:00（JST 10:00）
jobs:
  health-check:
    runs-on: ubuntu-latest
    steps:
      - run: npm ci
      - run: npm run build
      - shell: bash
        run: |
          set +e
          node ./dist/index.js --health-check --strict > health-check.json
          code=$?
          set -e
          # 2 = 配信網に拒否された取得だけ（v0.28.0）。::warning:: と summary に書いてジョブは成功にする
          if [ "$code" -eq 2 ]; then echo "::warning::..."; exit 0; fi
          exit "$code"
```

### 5.8 推奨運用フロー（README にも記載）

bulk DL は 51 分かかる重い処理なので、定期実行は **月次** が現実的。一方 `--health-check` は数秒で済むので **週次** 実行可能。階層化することで「日々のドリフトは canary」「累積変化は月次 bulk DL」と分担する。

```mermaid
graph LR
  M[月 1 回<br/>--bulk-download-everything]:::month --> Mb[4 パターン集計<br/>baseline 履歴追記]
  W[週 1 回<br/>--health-check]:::week --> Wb[6 種別 canary fetch<br/>parser 互換性検証]
  CI[CI weekly cron<br/>--health-check --strict]:::ci --> CIb[fail 時 GitHub Issues<br/>v0.7+ で自動化]

  classDef month fill:#cce5ff,stroke:#0066cc
  classDef week fill:#d4edda,stroke:#28a745
  classDef ci fill:#fff3cd,stroke:#ffc107
```

| 頻度          | コマンド                                   | 用途                          | 所要時間 |
| ------------- | ------------------------------------------ | ----------------------------- | -------- |
| 月 1 回       | `houki-nta-mcp --bulk-download-everything` | 4 パターン集計、baseline 履歴 | 〜51 分  |
| 週 1 回       | `houki-nta-mcp --health-check`             | 6 種別 canary fetch           | 〜数秒   |
| 週 1 回（CI） | GitHub Actions cron                        | parser 互換性確認             | 〜数十秒 |

ローカル運用例（cron / launchd）:

```cron
# 月初に bulk DL（毎月 1 日 03:00 JST）
0 3 1 * *  /usr/local/bin/houki-nta-mcp --bulk-download-everything > ~/.cache/houki-nta-mcp/last-bulk.log 2>&1

# 月曜に health-check（毎週月曜 09:00 JST）
0 9 * * 1  /usr/local/bin/houki-nta-mcp --health-check >> ~/.cache/houki-nta-mcp/health.log 2>&1
```

### 5.9 Lv-3a: soft-404 自動検知（v0.9.4 で実装）

国税庁サイトは存在しない URL に対して `HTTP 302 → /error/404.htm` のリダイレクトを返す運用で、最終ステータスは 200 OK・本体は 2007 bytes の「指定されたページを表示できませんでした」HTML。`fetchNtaPage` は redirect を follow するため、parser 層に到達して「`div.imp-cnt-tsutatsu#bodyArea` が見つかりません」という曖昧な失敗になっていた。

これを 5.6 の canary より早い段階で潰すため、`fetchNtaPage` 内に soft-404 検知を組み込む（[src/services/nta-scraper.ts](../src/services/nta-scraper.ts) の `isNtaSoft404` / `doFetch`）。

```mermaid
sequenceDiagram
  participant C as caller (health-check / bulk-download)
  participant F as fetchNtaPage
  participant N as nta.go.jp
  C->>F: GET /law/tsutatsu/kihon/sisan/sozoku/01.htm
  F->>N: HTTP request (redirect: 'follow')
  N-->>F: 302 → /error/404.htm
  N-->>F: 200 OK (2007 bytes, soft-404 HTML)
  Note over F: res.url が /error/404.htm に着地<br/>→ isNtaSoft404 が true
  F-->>C: throw NtaFetchError(status=404, "soft-404 (redirected to ...)")
  Note over C: parser を呼ばず、4xx 永続エラーとして即時 fail
```

判定条件: `redirect: 'follow'` 後の `res.url` が

1. `nta.go.jp` ホスト配下で
2. `/error/` で始まる pathname に着地し
3. 元の要求 URL と異なる

の 3 つをすべて満たした場合に soft-404 と判定する。`fetchNtaPage` の既存の「4xx は retry しない」永続エラー経路に乗せるため `status=404` で `NtaFetchError` を投げる。

これにより、次の URL drift が起きたときの error message は:

- **Before**: `parse: 通達本体 (div.imp-cnt-tsutatsu#bodyArea) が見つかりません`（原因不明）
- **After**: `fetch: soft-404 (redirected to https://www.nta.go.jp/error/404.htm)`（URL drift と即座に分かる）

### 5.10 Lv-3b: menu.htm を正典とした baseline drift 事前検知（v0.9.4 で実装）

5.6 の canary は「baseline URL が実 fetch + parse できるか」という事後検証だが、Lv-3b は「baseline URL が国税庁の現役通達インデックス (`/law/tsutatsu/menu.htm`) に**そもそも載っているか**」を事前検証する。canary が落ちる**前に** baseline 更新を促せる早期検知レイヤ。

国税庁サイトの URL 体系の罠は 2 つ:

1. **世代ディレクトリ移行**: 大改正があると `sozoku` → `sozoku2`, `hyoka` → `hyoka_new` のように新ディレクトリを切って旧本体は消す運用。`kaisei/` 階層だけ旧パスに残ることがある（例: `sisan/sozoku/kaisei/kaisei_a.htm` は今も生存）。
2. **通達ごとに URL 区切りが違う**: `shohi` / `shotoku` は `{章}/{節}.htm`、`hojin` は `{章}/{章}_{節}.htm` のアンダースコア形式。同じ「基本通達」でも生成ロジックが揃っていない。

これらを発見するため、[`src/services/menu-parser.ts`](../src/services/menu-parser.ts) で `menu.htm` を cheerio パースし、[`src/services/baseline-drift.ts`](../src/services/baseline-drift.ts) で `CANARY_TARGETS` と突合する。

```mermaid
flowchart LR
  M[/law/tsutatsu/menu.htm<br/>UTF-8、現役の正典] --> P[parseTsutatsuMenu]
  P --> ME[MenuEntry[]]
  CT[CANARY_TARGETS] --> CD[detectBaselineDrift]
  ME --> CD
  CD --> R{classifyDrift per target}
  R -->|baseline taxKey<br/>が menu に存在| OK[ok]
  R -->|baseline taxKey<br/>無 + 新世代有| MG[missing + newer=...]
  R -->|baseline taxKey<br/>無 + 新世代無| MS[missing]
  R -->|baseline taxKey<br/>有 + 新世代も有| GD[generation-drift]
```

判定の核は **taxKey 粒度**。baseline URL は節レベル (`shohi/01/04.htm`) だが menu は章レベル (`shohi/01.htm`) しか載せないため、`computeTaxKey()` で「ファイル名でも純粋数字ディレクトリ (章番号) でもない名前付きディレクトリの連鎖」を抽出して比較する。

```
shohi/01/04.htm                          → 'shohi'
sisan/sozoku2/01.htm                     → 'sisan/sozoku2'
hojin/01/01_03.htm                       → 'hojin'
sisan/sozoku/kaisei/kaisei_a.htm         → 'sisan/sozoku/kaisei'
```

世代サフィックス検出は `{base}\d+` / `{base}_new` / `{base}_[a-z]+` のパターンを兄弟ディレクトリ名から拾う。`sisan/sozoku` の baseline に対して menu に `sisan/sozoku2` があれば `newerGenerations=['sozoku2']` を返す。

> **注意点 (cheerio 落とし穴)**: 国税庁 menu.htm は世代移行後の旧版リンクを `<!-- -->` 内に **コメントアウトで死蔵**する運用 (例: 旧 `sisan/hyoka/01.htm` は HTML コメント内に残存)。`grep 'href='` だと拾えるが cheerio は解釈しないため、cheerio 出力を真の正典として扱うのが正解。

### 5.11 推奨 CI 構成 (v0.9.4 以降)

[.github/workflows/canary.yml](../.github/workflows/canary.yml) に 3 つの job を週次 cron で並列実行する。

| job              | strict | 目的                                                                                   |
| ---------------- | :----: | -------------------------------------------------------------------------------------- |
| `integration`    |   -    | `INTEGRATION=1 npm test` で実 fetch を含むテスト。配信網に拒否されたテストは skip し、`::warning::` と summary に書く（v0.28.0） |
| `health-check`   |   ✓    | 9 種別の canary fetch + parse。Lv-3a により soft-404 はここで明示的に fail する。終了コード 2（配信網に拒否された取得だけ）は `::warning::` と summary に書いて成功にする（v0.28.0） |
| `baseline-drift` |   -    | menu.htm 突合で世代移行を事前検知 (`generation-drift` は warning 扱いで fail させない)。JSON の `menuStatus` が `blocked` なら `::warning::` と summary に書く（v0.28.0） |

`health-check` で気付くより前に `baseline-drift` が generation-drift を上申し、運用者が baseline URL を更新する→ canary が落ちずに済む、という流れが理想。

## 6. Visibility design (Passive 検知)

レスポンスに staleness 情報を埋め込む。実装コストは DB の `fetched_at` 1 列読むだけで、追加コストは < 1ms。

### 6.1 Staleness state machine

```mermaid
stateDiagram-v2
  [*] --> Fresh: bulk DL 直後
  Fresh --> Stale: 1 週間経過
  Stale --> Outdated: 1 ヶ月経過
  Stale --> Fresh: 再 bulk DL
  Outdated --> Fresh: 再 bulk DL

  Fresh: fresh<br/>< 1 週間
  Stale: stale<br/>< 1 ヶ月
  Outdated: outdated<br/>> 1 ヶ月
```

| 閾値 | 通達は半年単位の改正があるため、1 ヶ月で outdated 警告は厳しめだが、無症状リスクを避けるため厳しい側に倒す |

### 6.2 Response への埋め込み

`nta_get_*` / `nta_search_*` のレスポンスに `freshness` フィールドを追加:

```json
{
  "results": [...],
  "freshness": {
    "oldest_fetched_at": "2026-04-15T08:00:00Z",
    "newest_fetched_at": "2026-05-03T23:22:31Z",
    "staleness": "stale",
    "days_since_oldest": 19,
    "warning": "一部ドキュメントが 19 日前のデータです。最新化するには `--bulk-download-everything` を実行してください"
  }
}
```

`outdated` 時のみ warning を出す。`fresh` / `stale` でも staleness フィールドは入れるが、`warning` は省略 or 任意。

文書系 5 ツール（`nta_search_qa`・`nta_search_tax_answer`・`nta_search_kaisei_tsutatsu`・`nta_search_jimu_unei`・`nta_search_bunshokaitou`）の範囲は、国税庁の索引にある文書（`document.orphaned_at` の無い行）だけです（v0.24.1、Issue #139、SPEC-NTA-SEARCH-RULES-017）。索引から消えた文書は bulk download が取り直さないので、範囲に入れると再 bulk DL で `fresh` に戻りません。

### 6.3 既存のレスポンスとの互換性

`freshness` は新規フィールドなので、既存クライアントは無視可能。MCP プロトコル的に破壊的変更にはならない。

## 7. Notification design (v0.7+)

v0.6.0 では実装しないが、設計だけ書いておく。

### 7.1 GitHub Issues 自動作成

CI canary が fail rate threshold を超えた場合、`gh issue create` で Issues を自動作成する。

```yaml
# 概念
- if: failure()
  run: |
    gh issue create \
      --title "Canary fail: $(date)" \
      --body "fail rate: ${FAIL_RATE} / details: ${SUMMARY}" \
      --label "resilience,auto"
  env:
    GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### 7.2 Slack/Discord webhook

GitHub Issues だけでは見落とすため、希望者は webhook で通知を受ける選択肢を提供する（環境変数で URL 設定）。これは v0.7+ で検討。

### 7.3 family 横断のヘルスダッシュボード

houki-hub-doc サイトに family 全体の health summary を集約する案。各 MCP が `~/.cache/{mcp}/health.json` を書き出し、CI でそれを fetch + 集約 + 可視化。

**重要**: ダッシュボードや通知の集約レイヤーで「クローラを共有実装」しないこと。各 MCP のクローラと 2 重実装になり Architecture E が崩れる。集約は **結果（report）の取り回し** に限定する。

## 8. v0.6.0 scope

```mermaid
graph LR
  subgraph v060["v0.6.0 で実装"]
    direction TB
    A[① Passive 検知<br/>= freshness in response]:::high
    B[② bulk DL 時の active 検知<br/>= 4 パターン集計 + 二重 threshold]:::high
    C[③ --health-check CLI<br/>= 6 種別 canary 手動起動]:::high
    D[④ CI canary 拡充<br/>= 週次自動]:::mid
    E[⑤ 運用フロー README<br/>= 月次 bulk DL + 週次 canary]:::high
  end

  subgraph future["v0.7+ で対応"]
    F[⑥ GitHub Issues 通知]:::low
    G[⑦ Slack/Discord webhook]:::low
    H[⑧ 回復層 (selector fallback)]:::low
    I[⑨ 代替源層 (e-Gov 突合)]:::low
  end

  classDef high fill:#d4edda,stroke:#28a745
  classDef mid fill:#fff3cd,stroke:#ffc107
  classDef low fill:#e2e3e5,stroke:#6c757d
```

### 実装タスク（v0.6.0）

| #   | タスク                                                                                     | ファイル / 領域                                       |
| --- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| 1   | `~/.cache/houki-nta-mcp/baseline-{doc_type}.json` 永続化基盤（直近 12 回ローテーション）   | `src/services/health-store.ts`（新規）                |
| 2   | 二重 threshold（`MIN_ABS` 種別別 + `MIN_RATE: 1%`）+ count drift（±20%）+ 構造変質（>50%） | `src/services/health-thresholds.ts`（新規）           |
| 3   | bulk-downloader に 4 パターン集計（new / updated / orphaned / moved）を統合                | 各 bulk-downloader                                    |
| 4   | `--health-check` CLI 実装（6 種別の代表 URL を canary fetch + parse）                      | `src/cli.ts` + `src/services/health-check.ts`（新規） |
| 5   | tool response に `freshness` フィールド追加（passive 検知、< 1ms）                         | `src/tools/handlers.ts`                               |
| 6   | CI canary workflow 追加（週次 cron）                                                       | `.github/workflows/canary.yml`                        |
| 7   | README に運用フロー（月次 bulk DL + 週次 canary）+ cron 例を記載                           | `README.md`                                           |
| 8   | テスト追加（health-store / threshold / canary）                                            | 各 test ファイル                                      |
| 9   | CHANGELOG 更新 + version bump 0.5.0 → 0.6.0 + publish                                      | repo root                                             |

## 9. Family-wide considerations

houki-nta-mcp の Resilience 設計は family の他 MCP（houki-egov / houki-saiketsu / houki-court / houki-mhlw）にも横展開可能な雛形になる。ただし以下の原則を守る:

- **検知ロジックは各 MCP の中に閉じ込める**（クローラ集約は禁止）
- **共有レイヤーは結果の集約・通知・可視化に限定**
- **共通基盤化するなら `@shuji-bonji/houki-resilience` のような薄いライブラリ**（health-store の I/F・staleness 判定・fail rate threshold ロジックのみ）

houki-nta-mcp の v0.6.0 で抽出された共通パターンを `houki-resilience` パッケージに昇格させるかは v0.7+ で判断する（houki-abbreviations の text-normalize 昇格と同じ流儀）。

## 10. Future work

- v0.7: GitHub Issues 通知 + CI canary workflow の本格運用
- v0.7: 回復層 — selector fallback の試験実装（最も壊れやすい parser から）
- v0.8: 代替源層 — e-Gov 法令 API との突合（kaisei tsutatsu 検知のクロスチェック）
- v0.x: `@shuji-bonji/houki-resilience` 共通パッケージへの昇格判断
