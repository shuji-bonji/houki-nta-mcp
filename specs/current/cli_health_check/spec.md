---
spec_id: NTA
kind: cli
approved: 2026-09-29
pr: 103
---
# 機能: cli_health_check（国税庁サイトの代表ページの確認と、基準（baseline）との比較）

- 版: current
- 起こした元: v0.21.2 の `src/cli.ts`（`--health-check`・`--check-baseline-drift`・`--strict`）、`src/services/health-check.ts`（`CANARY_TARGETS`）、`src/services/baseline-drift.ts`、`src/services/menu-parser.ts`、`src/services/health-store.ts`（baseline ファイル）、`src/services/health-thresholds.ts`、`src/services/bulk-aggregation.ts`、`src/services/baseline-drift.test.ts`、`src/services/health-store.test.ts`
- 関連する Issue: houki-nta-mcp #111（--check-baseline-drift の判定の対象外の 4 件。0.24.0）、#167（国税庁サイトの配信網が拒否した取得を、サイトの変化と分けて扱う。0.28.0）

この文書は「このコマンドは何をするか」を書きます。どう実装しているか（関数名・テーブル名）は書きません。「基準（baseline）」は 2 つある。`--health-check` と bulk download が使う baseline ファイル（種別ごとの件数の履歴）と、`--check-baseline-drift` が menu.htm と突き合わせる代表ページの URL（canary）である。

## アクター

- 運用者（国税庁サイトの構造の変更を、投入が失敗する前に知りたい人。CI の定期実行に組み込む人を含む）。`--health-check` で 9 件の代表ページを取得して解析できるかを確かめ、`--check-baseline-drift` で代表ページの URL が国税庁の通達の目次（`https://www.nta.go.jp/law/tsutatsu/menu.htm`）に今もあるかを確かめる

## 入力

| フラグ・環境変数         | 必須          | 内容                                                                                                                 |
| ------------------------ | ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `--health-check`         | どちらか 1 つ | 9 件の代表ページを順に取得し、それぞれの解析が通るかを確かめる                                                       |
| `--check-baseline-drift` | どちらか 1 つ | menu.htm を取得し、9 件の代表ページの URL が目次にあるか、同じ税目に新しい世代のディレクトリが出ていないかを確かめる |
| `--strict`               | 任意          | 失敗（`--health-check`）または drift（`--check-baseline-drift`）が 1 件以上あれば終了コード 1 で終わる。配信網に拒否された取得だけのときは終了コード 2（SPEC-NTA-CLI-HEALTH-CHECK-009・010）。CI 用      |
| `HOUKI_NTA_BASELINE_DIR` | 任意          | baseline ファイルの置き場所。無ければ `${XDG_CACHE_HOME:-~/.cache}/houki-nta-mcp/`                                   |

9 件の代表ページ（`doc_type` と URL）は次のとおり。

| `doc_type`         | 代表ページ                                                           | 解析が通る条件                             |
| ------------------ | -------------------------------------------------------------------- | ------------------------------------------ |
| `tsutatsu-shohi`   | `https://www.nta.go.jp/law/tsutatsu/kihon/shohi/01/04.htm`           | 節のページとして読める                     |
| `tsutatsu-shotoku` | `https://www.nta.go.jp/law/tsutatsu/kihon/shotoku/02/04.htm`         | 同上                                       |
| `tsutatsu-hojin`   | `https://www.nta.go.jp/law/tsutatsu/kihon/hojin/01/01_03.htm`        | 同上                                       |
| `tsutatsu-sozoku`  | `https://www.nta.go.jp/law/tsutatsu/kihon/sisan/sozoku2/01.htm`      | 同上                                       |
| `kaisei`           | `https://www.nta.go.jp/law/tsutatsu/kihon/shohi/kaisei/kaisei_a.htm` | 索引から個別ページの URL が 1 件以上取れる |
| `jimu-unei`        | `https://www.nta.go.jp/law/jimu-unei/jimu.htm`                       | 同上                                       |
| `bunshokaitou`     | `https://www.nta.go.jp/law/bunshokaito/01.htm`                       | 税目のリンクが 1 件以上取れる              |
| `tax-answer`       | `https://www.nta.go.jp/taxes/shiraberu/taxanswer/shohi/6101.htm`     | 題名が取れる                               |
| `qa-jirei`         | `https://www.nta.go.jp/law/shitsugi/shohi/02/19.htm`                 | 題名が取れる                               |

## 処理の流れ

図の中の番号は「できること」の仕様 ID の末尾 3 桁です。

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

## できること

### SPEC-NTA-CLI-HEALTH-CHECK-001 `--check-baseline-drift` は、代表ページの税目のディレクトリが目次にあれば `ok` にし、判定の対象外の代表ページは `not-applicable` にする

代表ページの URL から、`/law/tsutatsu/kihon/` の下の税目のディレクトリ（数字だけのディレクトリとファイル名を除いた部分。例: `shohi/01/04.htm` → `shohi`、`sisan/sozoku2/01.htm` → `sisan/sozoku2`、`shohi/kaisei/kaisei_a.htm` → `shohi/kaisei`）を取り、目次（menu.htm）の項目に同じディレクトリがあれば `status` を `ok` にする。改正通達の索引（`…/shohi/kaisei/kaisei_a.htm`）も同じ規則で `ok` になる。

`/law/tsutatsu/kihon/` の下でない代表ページ（`tax-answer`・`qa-jirei`・`jimu-unei`・`bunshokaitou`）と、`/law/tsutatsu/kihon/` の下でも税目のディレクトリを取れない代表ページは判定の対象外で、`status` は `not-applicable`、`message` に `drift 検知対象外` を含む。`not-applicable` の代表ページは、`driftCount`（SPEC-NTA-CLI-HEALTH-CHECK-003）にも、まとめの `OK` の数（SPEC-NTA-CLI-HEALTH-CHECK-007）にも数えない。結果の `entries` には 9 件すべてを並べる（v0.23.x までは対象外も `ok` にし、`<ok>/9 OK` の `<ok>` に数えていた。#111）。

### SPEC-NTA-CLI-HEALTH-CHECK-002 税目のディレクトリが目次に無ければ `missing` にし、新しい世代があれば `newerGenerations` に入れる

代表ページの税目のディレクトリが目次に無いときは `status` を `missing` にする。同じ親ディレクトリに、同じ名前に数字か `_new` を付けたディレクトリ（例: `sozoku` に対する `sozoku2`、`hyoka` に対する `hyoka_new`）が目次にあれば、それを `newerGenerations` に入れる（例: `['sozoku2']`）。無ければ `newerGenerations` は付かない（例: 目次に無い `zzz`）。

### SPEC-NTA-CLI-HEALTH-CHECK-003 税目のディレクトリが目次にあり、新しい世代も目次にあれば `generation-drift` にする

代表ページの税目のディレクトリが目次にあり、かつ同じ親ディレクトリに新しい世代のディレクトリも目次にあるときは、`status` を `generation-drift` にし、`newerGenerations` にその名前を入れる。例: 目次に `sisan/sozoku2` と `sisan/sozoku3` の両方があり、代表ページが `sisan/sozoku2/01.htm` なら、`generation-drift` で `newerGenerations` は `['sozoku3']`。結果の `driftCount` は `missing` と `generation-drift` の件数の合計である（`ok` と `not-applicable` は数えない）。

### SPEC-NTA-CLI-HEALTH-CHECK-004 baseline ファイルは `HOUKI_NTA_BASELINE_DIR`、無ければ `XDG_CACHE_HOME` の下に種別ごとに置く

種別ごとの baseline ファイルは `baseline-<doc_type>.json` で、置き場所は次の順で決める。

1. 環境変数 `HOUKI_NTA_BASELINE_DIR` があればそのディレクトリ。例: `HOUKI_NTA_BASELINE_DIR=/tmp/custom` なら `qa-jirei` の baseline は `/tmp/custom/baseline-qa-jirei.json`
2. 無ければ `$XDG_CACHE_HOME/houki-nta-mcp/`。例: `XDG_CACHE_HOME=/tmp/xdg` なら `tax-answer` の baseline は `/tmp/xdg/houki-nta-mcp/baseline-tax-answer.json`
3. どちらも無ければ `~/.cache/houki-nta-mcp/`

### SPEC-NTA-CLI-HEALTH-CHECK-005 baseline ファイルが無い・壊れている・種別が違うときは、履歴の無い baseline として扱う

baseline ファイルを読むとき、ファイルが無い、JSON として読めない、`doc_type` が求めた種別と違う、`history` が配列でない、のどれかなら、その種別の履歴が空（`history: []`）として扱い、エラーにしない。ファイルがあって形が合えば、`history` の各記録（`ranAt`・`totalEntries`・`documentsFetched`・`documentsFailed`・`newDocs`・`updatedDocs`・`orphanedDocs`・`movedDocs`・`failRate`・`durationMs`）をそのまま読む。

### SPEC-NTA-CLI-HEALTH-CHECK-006 bulk download の記録は baseline ファイルに追記し、直近 12 件だけを残す

bulk download が終わったときの記録は、その種別の baseline ファイルの `history` の末尾に追記する。ファイルが無ければ作り、途中のディレクトリが無ければ作る。`history` が 12 件を超えたら古いものから捨て、直近 12 件を残す。例: 15 回追記すると、最初の 3 件が捨てられ、4 回目から 15 回目までの 12 件が残る。

### SPEC-NTA-CLI-HEALTH-CHECK-007 `--check-baseline-drift` のまとめの行は、判定の対象の件数を分母にし、対象外の件数を別に出す

`--check-baseline-drift` は、標準エラー出力の 1 件ごとの行で `not-applicable` に `-` を付け、まとめの行を `[drift-check] <ok の件数>/<判定の対象の件数> OK, drift=<driftCount>, 対象外=<not-applicable の件数> (<秒>s)` にする。判定の対象の件数は、`entries` の件数から `not-applicable` の件数を引いた数である。`--strict` の終了コード（`driftCount` が 1 以上なら 1）は変わらない。

例: 今の代表ページ 9 件（判定の対象は基本通達 4 種と改正通達の索引の 5 件）で目次に問題が無ければ、まとめの行は `[drift-check] 5/5 OK, drift=0, 対象外=4 (<秒>s)`（v0.23.x では `[drift-check] 9/9 OK, drift=0 (<秒>s)`。#111）。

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

## できないこと

- 代表ページの URL を設定で差し替えること（9 件は固定。国税庁サイトの世代移行があれば、`--check-baseline-drift` の `newerGenerations` を見て houki-nta-mcp 側の URL を更新する）
- `--health-check` で、代表ページ以外（投入した全節・全文書）を確かめること
- 目次（menu.htm）の下にない種別（タックスアンサー・質疑応答事例・事務運営指針・文書回答事例）の drift を判定すること
- baseline ファイルを CLI から消す・作り直すこと（ファイルを消せば履歴の無い baseline になる。SPEC-NTA-CLI-HEALTH-CHECK-005）

## 未決

初版起こしで見つけた、意図か不具合かを人が決める項目です。決まったら「できること」に ID を振るか、`specs/changes/` の差分にします。

意図か不具合かの判断が要る項目は houki-nta-mcp の Issue に移し、ここには題と Issue の番号だけを残します。今の振る舞いのままでよくテストが無いだけの項目は、受入テストを書いてから「できること」に ID を振ります。

1. **`--health-check` の動きと表示。** 9 件の代表ページを順に（約 1.1 秒あけて）取得し、解析が通れば `status: "ok"`、取得か解析に失敗すれば `status: "fail"` と `error`（`fetch: <理由>` / `parse: <理由>`）にして、失敗しても次へ進む。配信網に拒否された取得の扱い（`status: "blocked"`、件数、まとめの行、終了コード 2）は SPEC-NTA-CLI-HEALTH-CHECK-009 で決めた。標準エラー出力に `[health-check] starting canary fetch for 9 targets...` と 1 件ごとの進捗を出し、標準出力に `ranAt`・`durationMs`・`results`・`ok`・`fail`・`blocked` と、種別ごとの baseline の最終実行（`baselineStaleness[doc_type]` の `lastRun`・`daysAgo`。履歴が無ければどちらも `null`）を JSON で出す。`--strict` で `fail` が 1 件以上あれば終了コード 1、`--strict` が無ければ失敗があっても終了コード 0。拒否の扱い（009）は受入テストを書く。それ以外はテストが無い。ID を振るのは受入テストを書いてから。
2. **`--check-baseline-drift` の表示と終了コード。** 標準エラー出力に `[drift-check] fetching /law/tsutatsu/menu.htm ...`、目次の項目数、1 件ごとに `✓`（ok）/ `⚠`（generation-drift）/ `✗`（missing）/ `-`（not-applicable）と `message`・`newer:`、`[drift-check] <ok の件数>/<判定の対象の件数> OK, drift=<driftCount>, 対象外=<not-applicable の件数> (<秒>s)`（SPEC-NTA-CLI-HEALTH-CHECK-007） を出し、標準出力に `ranAt`・`durationMs`・`menuUrl`・`menuStatus`・`menuEntryCount`・`entries`・`driftCount` を JSON で出す。`--strict` で `driftCount` が 1 以上なら終了コード 1、無ければ 0。menu.htm の取得が配信網に拒否されたときは SPEC-NTA-CLI-HEALTH-CHECK-010 で決めた。menu.htm の取得がほかの理由で失敗したときは、例外で終わり、`--strict` の有無にかかわらず終了コード 1 で JSON を出さない（v0.27.1 の動き）。判定（SPEC-NTA-CLI-HEALTH-CHECK-001〜003）はテストがあり、拒否の扱い（010）は受入テストを書く。それ以外のコマンドとしての表示と終了コードはテストが無い。ID を振るのは受入テストを書いてから。
3. **bulk download の後の警告のしきい値。** bulk download の記録（SPEC-NTA-CLI-HEALTH-CHECK-006）を前回までの履歴と比べ、失敗率が種別ごとの下限（件数と率の両方）を超えたとき、総件数が履歴の中央値から 20% 以上ずれたとき、更新された文書が 50% を超えたとき、に `⚠ health warning:` と理由を標準エラー出力に出し、結果の JSON の `health.warn` を `true` にする。履歴が無い初回は件数のずれを判定しない。しきい値の計算はテストがある（`src/services/health-thresholds.test.ts`・`src/services/bulk-aggregation.test.ts`）が、内部の計算式の単位で、CLI の出力としては確かめていない。しきい値の値を仕様にするかは人が決める。
5. **目次の項目のうち、コメントの中にある旧版のリンクは拾わない。** 目次には世代移行した旧版のリンクが HTML のコメントの中に残っているが、判定には使わない（ブラウザーの表示と同じ）。テストは目次の解析の単位（`src/services/menu-parser.test.ts`）にある。ID を振るのは受入テストを書いてから。
