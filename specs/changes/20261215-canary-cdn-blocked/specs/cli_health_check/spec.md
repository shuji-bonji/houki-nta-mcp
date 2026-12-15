# 差分: cli_health_check（20261215-canary-cdn-blocked）

`specs/current/cli_health_check/spec.md` に対する差分です。見出しの単位で置き換えます。

- `ADDED` の `### SPEC-…` は、current の「できること」の末尾（SPEC-NTA-CLI-HEALTH-CHECK-007 の節の後）に 008・009・010 の順で足す
- 冒頭の「関連する Issue」の末尾に `、#167（国税庁サイトの配信網が拒否した取得を、サイトの変化と分けて扱う。0.28.0）` を足す
- 「入力」の表の `--strict` の行の「内容」を `失敗（--health-check）または drift（--check-baseline-drift）が 1 件以上あれば終了コード 1 で終わる。配信網に拒否された取得だけのときは終了コード 2（SPEC-NTA-CLI-HEALTH-CHECK-009・010）。CI 用` にする
- 「処理の流れ」の図は、下の「図」のとおりに置き換える
- 「未決」の 1 と 2 は、下の「未決の書き換え」のとおりに置き換える
- 「アクター」、「できないこと」、未決の 3 と 5 は変えない

## ADDED

### SPEC-NTA-CLI-HEALTH-CHECK-008 国税庁サイトへの取得が HTTP 403 で、応答の `server` が `CloudFront` なら、配信網に拒否された取得として扱い、根拠のヘッダーを残す

`--health-check` と `--check-baseline-drift` は、国税庁サイトへの取得が HTTP 403 で終わり、その応答のヘッダー `server` の値が `CloudFront`（大文字と小文字は区別しない）のとき、その取得を「配信網に拒否された取得」として扱う。国税庁サイトは CloudFront を通して配信されている。元のサーバーが返した応答の `server` は元のサーバーの値（2026-12-15 JST の時点で `Apache`）で、CloudFront が自分で返す応答（AWS WAF の拒否を含む）の `server` は `CloudFront` になる、という前提で見分ける（この前提は proposal.md の「確かめていない点」1 で、実装の後に確かめる）。

- 配信網に拒否された取得は、国税庁サイトの構造の変化（ページが無い・形が変わった）を表さない。代表ページの解析の失敗とも、menu.htm の目次の変化とも分けて扱う（SPEC-NTA-CLI-HEALTH-CHECK-009・010）
- 結果の JSON に `blocked` を付け、応答のヘッダー `server`・`x-cache`・`x-amz-cf-id` の値を `server`・`xCache`・`cfId` に入れる。ヘッダーが無ければその項目は `null`
- 拒否されたときも、取り直し（retry）はしない。403 は今までどおり取り直さない 4xx である（SPEC-NTA-COMMON-ERRORS-018）
- HTTP 403 でも `server` が `CloudFront` でない応答（元のサーバーが返した 403）は、今までどおり取得の失敗である

例: GitHub Actions の実行環境から `https://www.nta.go.jp/taxes/shiraberu/taxanswer/shohi/6101.htm` を取得し、応答が `403`、`server: CloudFront`、`x-cache: Error from cloudfront`、`x-amz-cf-id: <ID>` なら、配信網に拒否された取得で、`blocked` は `{ "server": "CloudFront", "xCache": "Error from cloudfront", "cfId": "<ID>" }`。同じ 403 で `server: Apache` なら、取得の失敗（v0.27.1 では、どちらも取得の失敗だった。#167）。

### SPEC-NTA-CLI-HEALTH-CHECK-009 `--health-check` は、配信網に拒否された代表ページを `blocked` にして別に数え、`--strict` では拒否だけなら終了コード 2 で終わる

`--health-check` は、代表ページの取得が配信網に拒否されたとき（SPEC-NTA-CLI-HEALTH-CHECK-008）、その代表ページの結果を次のようにする。解析はしない。

- `status` は `blocked`（`ok` でも `fail` でもない）
- `error` は `fetch: HTTP 403 Forbidden（国税庁サイトの配信網が要求を拒否しました）`
- `blocked` に SPEC-NTA-CLI-HEALTH-CHECK-008 の 3 項目。`status` が `ok` と `fail` の結果には `blocked` を付けない

結果の JSON の最上位に `blocked`（`status` が `blocked` の件数）を足す。`ok`・`fail`・`blocked` の合計は代表ページの件数（9）になる。標準エラー出力は、1 件ごとの行の印を `ok` は `✓`、`fail` は `✗`、`blocked` は `⊘` にし、まとめの行を `[health-check] <ok>/<代表ページの件数> OK, fail=<fail>, blocked=<blocked> (<秒>s)` にする。

終了コードは次のとおり。

| `--strict` | `fail` | `blocked` | 終了コード | 標準エラー出力の最後の行 |
| --- | --- | --- | --- | --- |
| あり | 1 以上 | 問わない | 1 | `[health-check] --strict: <fail> canary failed → exit 1` |
| あり | 0 | 1 以上 | 2 | `[health-check] --strict: <blocked> canary blocked by CDN → exit 2` |
| あり | 0 | 0 | 0 | ― |
| なし | 問わない | 問わない | 0 | ― |

例: 9 件のうち 7 件が `ok`、2 件が配信網に拒否されたとき、まとめの行は `[health-check] 7/9 OK, fail=0, blocked=2 (<秒>s)`、標準出力の JSON は `ok: 7`・`fail: 0`・`blocked: 2`、`--strict` 付きなら終了コード 2（v0.27.1 では、拒否された 2 件は `status: "fail"`、まとめの行は `[health-check] 7/9 OK (<秒>s)`、`--strict` 付きなら終了コード 1 だった。#167）。

### SPEC-NTA-CLI-HEALTH-CHECK-010 `--check-baseline-drift` は、menu.htm の取得が配信網に拒否されたら、判定せずに `menuStatus: "blocked"` を出して終わる

`--check-baseline-drift` は、結果の JSON に `menuStatus` を常に付ける。menu.htm を取得できたときは `ok` で、判定（SPEC-NTA-CLI-HEALTH-CHECK-001〜003）は今までどおりである。

menu.htm の取得が配信網に拒否されたとき（SPEC-NTA-CLI-HEALTH-CHECK-008）は、例外で終わらず、次の結果を出して終わる。

- `menuStatus` は `blocked`、`blocked` に SPEC-NTA-CLI-HEALTH-CHECK-008 の 3 項目。`menuStatus` が `ok` のときは `blocked` を付けない
- 判定をしないので、`entries` は空の配列、`menuEntryCount` は `0`、`driftCount` は `0`
- 標準エラー出力のまとめの行は `[drift-check] menu.htm の取得を国税庁サイトの配信網が拒否しました（HTTP 403）。判定していません (<秒>s)`
- 終了コードは、`--strict` 付きなら 2（標準エラー出力の最後の行は `[drift-check] --strict: menu.htm blocked by CDN → exit 2`）、`--strict` 無しなら 0

menu.htm の取得がほかの理由で失敗したとき（配信網に拒否されていない 403、そのほかの HTTP の失敗、タイムアウト、接続の失敗）は、この ID の外で、今までどおりである。

例: GitHub Actions の実行環境で menu.htm の取得が `403`・`server: CloudFront` で終わったとき、`--strict` 無しなら、標準出力の JSON は `menuStatus: "blocked"`・`entries: []`・`driftCount: 0` で、終了コード 0（v0.27.1 では、例外で終わり、`--strict` 無しでも終了コード 1 で、JSON を出さなかった。#167）。

## 図

```mermaid
flowchart TD
  subgraph --check-baseline-drift
    A0["menu.htm を取得する"] --> A1{"配信網に拒否されたか（008）"}
    A1 -- はい --> A2["menuStatus: blocked。判定しない。--strict なら exit 2、無ければ 0（010）"]
    A1 -- いいえ --> A["目次の項目を集める（menuStatus: ok）"]
    A --> B["代表ページ 9 件を順に判定する"]
    B --> C{"URL が /law/tsutatsu/kihon/ の下か"}
    C -- いいえ --> D["not-applicable（判定の対象外）（001）"]
    C -- はい --> E{"税目のディレクトリが目次にあるか"}
    E -- ない --> F["missing。同じ税目の新しい世代が目次にあれば newerGenerations に入れる（002）"]
    E -- ある --> G{"同じ税目の新しい世代も目次にあるか"}
    G -- ある --> H["generation-drift と newerGenerations（003）"]
    G -- ない --> I["ok（001）"]
    D --> J["結果を標準エラー出力と標準出力の JSON に出す。まとめの分母は判定の対象の件数（007）。--strict で drift があれば exit 1（未決 2）"]
    F --> J
    H --> J
    I --> J
  end
  subgraph --health-check
    K["代表ページ 9 件を順に取得して解析する（未決 1）"] --> K1{"配信網に拒否されたか（008）"}
    K1 -- はい --> K2["status: blocked。解析しない（009）"]
    K1 -- いいえ --> K3["ok か fail（未決 1）"]
    K2 --> L["baseline ファイルから種別ごとの最終実行日を読む（004・005）"]
    K3 --> L
    L --> M["結果を標準エラー出力と標準出力の JSON に出す。--strict で fail があれば exit 1、blocked だけなら exit 2（009）"]
  end
  subgraph bulk download の後
    N["種別ごとの件数の集計を baseline ファイルに追記する（006）"] --> O["前回までの履歴と比べて警告を出す（未決 3）"]
  end
```

## 未決の書き換え

1. **`--health-check` の動きと表示。** 9 件の代表ページを順に（約 1.1 秒あけて）取得し、解析が通れば `status: "ok"`、取得か解析に失敗すれば `status: "fail"` と `error`（`fetch: <理由>` / `parse: <理由>`）にして、失敗しても次へ進む。配信網に拒否された取得の扱い（`status: "blocked"`、件数、まとめの行、終了コード 2）は SPEC-NTA-CLI-HEALTH-CHECK-009 で決めた。標準エラー出力に `[health-check] starting canary fetch for 9 targets...` と 1 件ごとの進捗を出し、標準出力に `ranAt`・`durationMs`・`results`・`ok`・`fail`・`blocked` と、種別ごとの baseline の最終実行（`baselineStaleness[doc_type]` の `lastRun`・`daysAgo`。履歴が無ければどちらも `null`）を JSON で出す。`--strict` で `fail` が 1 件以上あれば終了コード 1、`--strict` が無ければ失敗があっても終了コード 0。拒否の扱い（009）は受入テストを書く。それ以外はテストが無い。ID を振るのは受入テストを書いてから。
2. **`--check-baseline-drift` の表示と終了コード。** 標準エラー出力に `[drift-check] fetching /law/tsutatsu/menu.htm ...`、目次の項目数、1 件ごとに `✓`（ok）/ `⚠`（generation-drift）/ `✗`（missing）/ `-`（not-applicable）と `message`・`newer:`、`[drift-check] <ok の件数>/<判定の対象の件数> OK, drift=<driftCount>, 対象外=<not-applicable の件数> (<秒>s)`（SPEC-NTA-CLI-HEALTH-CHECK-007） を出し、標準出力に `ranAt`・`durationMs`・`menuUrl`・`menuStatus`・`menuEntryCount`・`entries`・`driftCount` を JSON で出す。`--strict` で `driftCount` が 1 以上なら終了コード 1、無ければ 0。menu.htm の取得が配信網に拒否されたときは SPEC-NTA-CLI-HEALTH-CHECK-010 で決めた。menu.htm の取得がほかの理由で失敗したときは、例外で終わり、`--strict` の有無にかかわらず終了コード 1 で JSON を出さない（v0.27.1 の動き）。判定（SPEC-NTA-CLI-HEALTH-CHECK-001〜003）はテストがあり、拒否の扱い（010）は受入テストを書く。それ以外のコマンドとしての表示と終了コードはテストが無い。ID を振るのは受入テストを書いてから。
