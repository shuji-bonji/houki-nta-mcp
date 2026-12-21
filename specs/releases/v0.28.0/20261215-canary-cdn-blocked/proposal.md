---
approved: 2026-12-15
pr: 168
implementation: required
targets: [cli_health_check]
---

# 変更: Canary の取得が国税庁サイトの配信網（CloudFront）に拒否されたとき、サイトの変化と分けて扱う（nta #167）

- 対象: `cli_health_check` の `specs/current/cli_health_check/spec.md`
- 実装の変更の補足: 下の「実装の変更」
- 状態: 取り込み済み（v0.28.0）
- 起こした日: 2026-12-15（JST）
- 起こした役: Spec Steward
- 対象 Issue: houki-nta-mcp #167（Canary が国税庁サイトの配信網（CloudFront）の 403 で落ちる。拒否された取得をサイトの変化と区別したい）
- 出発点: #167 の「期待する形（案）」1〜4。5（監視を拒否されない場所で続ける）はこの差分の外（下の「この差分の外で見つけたこと」1）
- 差分の書き方: 見出しの単位（ADDED 008・009・010）。ID の無い節（「入力」の `--strict` の行、「処理の流れ」の図、「未決」の 1・2）は、差分の spec.md の冒頭の指示どおりに書き換える
- 前提: main の `8018641`（版 0.27.1）から切った。2026-12-15 JST に `git ls-remote https://github.com/shuji-bonji/houki-nta-mcp refs/heads/main` で origin の main と同じ `8018641c…` であることを確かめた。`specs/changes/` は空（`.gitkeep` だけ）だった
- 版: 0.28.0（minor。`--health-check` の `status` に `blocked` が増え、`--strict` の終了コードに 2 が増え、`--check-baseline-drift` の JSON に `menuStatus` が増える。下の「人が判断すること」5）

## なぜ変えるか

Canary（`.github/workflows/canary.yml`）は、国税庁サイトの構造が変わったことを、投入が失敗する前に知らせるためのものである。2026-12-14 から、Canary が国税庁サイトの 403 で落ちるようになった。落ちるジョブは実行のたびに変わり、リクエストの中身が同じでも、通るジョブと拒否されるジョブがある（#167 の表）。shuji の Mac からは同じページが 200 で取れる。国税庁サイトは CloudFront を通して配信されているので、CloudFront の前段（AWS WAF など）が GitHub Actions の実行環境の IP の一部を拒否していると見ている。

今の `--health-check` と `--check-baseline-drift` は、この拒否を「代表ページが取れない」「menu.htm が取れない」と同じに扱う。そのため、Canary の失敗が国税庁サイトの変化なのか、取得の拒否なのかを、結果から見分けられない。再実行しても、拒否される IP に当たるかどうかで結果が変わる。

## 今の動き（v0.27.1）

2026-12-15 JST に、main `8018641` の `src/services/nta-scraper.ts`（`doFetch` の `if (!res.ok)`）、`src/services/health-check.ts`（`runHealthCheck` の `catch (fetchErr)`）、`src/services/baseline-drift.ts`（`detectBaselineDrift` の `fetchNtaPage(menuUrl, …)`）、`src/cli.ts`（`runHealthCheckCli`・`runBaselineDriftCli`）、`src/index.ts`（`main().catch` で `process.exit(1)`）を読んだ。

| 場面 | 結果 | 終了コード |
| --- | --- | --- |
| `--health-check` で代表ページの取得が 403 | `status: "fail"`、`error: "fetch: HTTP 403 Forbidden"`。応答のヘッダーは残らない | `--strict` 付きなら 1、無ければ 0 |
| `--check-baseline-drift` で menu.htm の取得が 403 | `NtaFetchError` が `detectBaselineDrift` から投げられ、`main().catch` で `fatal error` を出す。JSON は出ない | `--strict` の有無にかかわらず 1 |
| `INTEGRATION=1 npm test` で国税庁サイトへの取得が 403 | テストが失敗する（`NtaFetchError: HTTP 403 Forbidden`、`expected '国税庁サイトからの取得に失敗: HTTP 403 Forbidden' to be undefined`） | 1 |

`NtaFetchError` は `status`（403）を持つが、応答のヘッダーは持たない。403 は取り直さない（SPEC-NTA-COMMON-ERRORS-018）。

## 変えた後の動き

1. **配信網に拒否された取得を見分ける（CLI-HEALTH-CHECK-008、ADDED）。** HTTP 403 で、応答のヘッダー `server` が `CloudFront` のときを「配信網に拒否された取得」とする。根拠として `server`・`x-cache`・`x-amz-cf-id` を結果の `blocked` に残す。`server` が `CloudFront` でない 403（元のサーバーが返した 403）は今までどおり取得の失敗
2. **`--health-check` は拒否を `status: "blocked"` にして別に数える（CLI-HEALTH-CHECK-009、ADDED）。** 最上位に `blocked` の件数を足し、まとめの行を `[health-check] <ok>/9 OK, fail=<fail>, blocked=<blocked> (<秒>s)` にする。`--strict` では、`fail` が 1 件以上なら 1、`fail` が 0 で `blocked` が 1 件以上なら 2
3. **`--check-baseline-drift` は menu.htm の拒否で例外にせず `menuStatus: "blocked"` を出して終わる（CLI-HEALTH-CHECK-010、ADDED）。** `menuStatus` は常に付け、取れたときは `ok`。拒否のときは判定せず、`entries: []`・`menuEntryCount: 0`・`driftCount: 0`。`--strict` 付きなら終了コード 2、無ければ 0
4. **Canary の workflow と `INTEGRATION=1` のテスト（仕様の外。下の「実装の変更」）。** workflow は終了コード 2 と `menuStatus: "blocked"` を警告（`::warning::` とジョブの summary）にしてジョブを成功にする。`INTEGRATION=1` のテストは、配信網に拒否された 403 のときは skip して理由を残す

## 変わる仕様 ID

| 種類     | 仕様 ID                                                             |
| -------- | ------------------------------------------------------------------- |
| ADDED    | SPEC-NTA-CLI-HEALTH-CHECK-008・009・010                             |
| MODIFIED | なし（ID の無い節: 「入力」の `--strict` の行、「処理の流れ」の図、「未決」の 1・2） |
| REMOVED  | なし                                                                |

ADDED 3、MODIFIED 0、REMOVED 0。新しい ID は `npx spec-ids next cli_health_check --count 3` で取った（2026-12-15 JST、`SPEC-NTA-CLI-HEALTH-CHECK-008`〜`010`）。

Issue の「期待する形（案）」との対応:

| Issue の案 | この差分の答え | 仕様 ID |
| --- | --- | --- |
| 1. 403 のうち配信網が拒否したものを見分け、根拠のヘッダーを残す | `server: CloudFront` で見分け、`server`・`x-cache`・`x-amz-cf-id` を `blocked` に残す | 008 |
| 2. `--health-check` で拒否を `fail` と別の状態にし、件数と終了コードを分ける | `status: "blocked"`、最上位の `blocked`、`--strict` で拒否だけなら 2 | 009 |
| 3. `--check-baseline-drift` で menu.htm の拒否を例外にせず JSON に書く | `menuStatus: "blocked"`、`--strict` で 2、無ければ 0 | 010 |
| 4. workflow は拒否だけなら警告、`integration` は skip | 実装の変更（workflow とテスト。仕様 ID は振らない） | ― |
| 5. 監視を拒否されない場所で続ける | この差分の外 | ― |

## 変わらない振る舞い

- MCP のツール（`nta_get_*` / `nta_search_*`）が国税庁サイトの 403 を受けたときの応答（`SOURCE_API_ERROR`・`retryable: false`。SPEC-NTA-COMMON-ERRORS-018）。配信網の拒否を区別するかは、この差分の外（下の「この差分の外で見つけたこと」2）
- 403 を取り直さないこと、取得の間隔（約 1.1 秒）
- `--health-check` の代表ページ 9 件と、解析が通る条件
- `--check-baseline-drift` の判定（001〜003）、まとめの行（007）、menu.htm がほかの理由で取れないときの動き（例外、終了コード 1）
- `--strict` で `fail` が 1 件以上あるときの終了コード 1、`driftCount` が 1 以上あるときの終了コード 1
- bulk download と baseline ファイル（004〜006）

## 互換性（0.28.0 の CHANGELOG に書くもの）

| 場面 | 0.27.1 | 0.28.0 |
| --- | --- | --- |
| `--health-check` で代表ページの取得が 403・`server: CloudFront` | `status: "fail"`、`--strict` で終了コード 1 | `status: "blocked"` と `blocked`（ヘッダー 3 項目）、最上位の `blocked` に件数、`--strict` で `fail` が 0 なら終了コード 2 |
| `--health-check` の結果の JSON | `ok`・`fail` | `ok`・`fail`・`blocked` |
| `--health-check` のまとめの行 | `[health-check] <ok>/9 OK (<秒>s)` | `[health-check] <ok>/9 OK, fail=<fail>, blocked=<blocked> (<秒>s)` |
| `--check-baseline-drift` で menu.htm の取得が 403・`server: CloudFront` | 例外（`fatal error`）、JSON 無し、終了コード 1 | `menuStatus: "blocked"` の JSON、`--strict` で終了コード 2、無ければ 0 |
| `--check-baseline-drift` の結果の JSON | `menuStatus` 無し | `menuStatus`（`ok` / `blocked`）を常に付ける |

`--health-check --strict` の終了コードを `!= 0` で見ている呼び出し側（README の cron の例など）は、拒否だけのときも今までどおり 0 以外を受け取る。`== 1` で見ている呼び出し側は、拒否だけのときに 1 でなく 2 を受け取る。

CHANGELOG の文の案:

```markdown
### Changed

- `--health-check` と `--check-baseline-drift` は、国税庁サイトへの取得が HTTP 403 で、応答の `server` が `CloudFront` のとき、配信網に拒否された取得として扱うようにしました（#167）。GitHub Actions の実行環境の IP の一部が拒否され、Canary が国税庁サイトの変化と関係なく落ちていたためです。根拠として応答のヘッダー `server`・`x-cache`・`x-amz-cf-id` を結果の `blocked` に残します
  - `--health-check`: 拒否された代表ページは `status: "blocked"` になり、結果の JSON の `blocked` に件数が入ります。まとめの行は `[health-check] <ok>/9 OK, fail=<fail>, blocked=<blocked> (<秒>s)` です。`--strict` では、`fail` が 0 で `blocked` が 1 件以上なら終了コード 2 で終わります（0.27.1 までは `status: "fail"` で終了コード 1）
  - `--check-baseline-drift`: 結果の JSON に `menuStatus`（`ok` / `blocked`）を付けます。menu.htm の取得が拒否されたときは、判定せずに `menuStatus: "blocked"` を出して終わり、`--strict` 付きなら終了コード 2、無ければ 0 です（0.27.1 までは例外で終わり、`--strict` が無くても終了コード 1）
- Canary の workflow は、拒否だけのときはジョブを失敗にせず、警告とジョブの summary に書くようにしました。`INTEGRATION=1` のテストは、配信網に拒否された 403 のときは skip します
```

houki-research-skill で関係する箇所: `--health-check`・`--check-baseline-drift` は Skill の手順で使っていない（2026-12-15 JST に `skills/houki-research-skill` で `grep -rn "health-check\|baseline-drift" --include=*.md`（CHANGELOG を除く）で探し、該当なし）。

## 呼び出し例への影響

houki-hub の `site/docs/specs/houki-nta/cli_health_check.md` は `specs/current/` から作るページで、取り込みの後に hub の側で作り直す。`scripts/reference-examples/` に CLI の呼び出し例は無い。tools/list は変わらないので、`site/docs/reference/mcp/houki-nta.md` の作り直しは要らない。

## 実装 PR で直す文書

| #   | 場所 | 直すこと |
| --- | --- | --- |
| 1   | CHANGELOG 0.28.0 | 上の「互換性」の文。`Changed` に #167。`Closes #167` は実装 PR の本文に書く |
| 2   | README の「HP 構造変更耐性」の箇条と、週次の運用の表（`--health-check` / `--check-baseline-drift` / GitHub Actions cron の行） | 配信網に拒否された取得を `blocked` として分けること、`--strict` の終了コード 2 を足す |
| 3   | `docs/RESILIENCE.md` §5.6 の出力例と workflow の例 | まとめの行の形と、終了コード 2 の扱い |
| 4   | houki-hub `site/docs/specs/houki-nta/cli_health_check.md`（別の PR） | 取り込みの後に作り直す |

## 実装の変更

- `src/services/nta-scraper.ts`: `doFetch` の `if (!res.ok)` で、`NtaFetchError` に応答のヘッダー `server`・`x-cache`・`x-amz-cf-id` の値を持たせる（無ければ持たせない）。403 かつ `server` が `CloudFront`（大文字と小文字は区別しない）かを返す関数を 1 か所に置く（`health-check.ts`・`baseline-drift.ts`・`INTEGRATION=1` のテストが使う）。取り直しの判定は変えない
- `src/services/health-check.ts`: `CanaryResult` の `status` に `blocked` を足し、`blocked?: { server: string | null; xCache: string | null; cfId: string | null }` を足す。`HealthCheckResult` に `blocked: number` を足す。`catch (fetchErr)` で拒否なら `status: "blocked"`
- `src/services/baseline-drift.ts`: `BaselineDriftResult` に `menuStatus: 'ok' | 'blocked'` と `blocked?` を足す。menu.htm の取得が拒否なら、判定せずにその結果を返す。ほかの失敗は今までどおり投げる
- `src/cli.ts`: `runHealthCheckCli` の印（`⊘`）・まとめの行・終了コード 2。`runBaselineDriftCli` の拒否のときの行と終了コード 2（`--strict` 付きのとき）。`--help` の `--strict` の説明に終了コード 2 を足す
- `.github/workflows/canary.yml`:
  - `health-check`: `--health-check --strict` の終了コードが 2 なら `::warning::` と `$GITHUB_STEP_SUMMARY` に拒否された件数と `blocked` を書いてステップを成功にし、1 ならそのまま失敗にする
  - `baseline-drift`: `--strict` は付けないまま（今の運用）、標準出力の JSON の `menuStatus` が `blocked` なら `::warning::` と `$GITHUB_STEP_SUMMARY` に書く
  - `integration`: 下のテストの skip を `::warning::` で見えるようにする
- `INTEGRATION=1` のテスト（`src/services/nta-scraper.test.ts` の 1 件、`src/tools/handlers.test.ts` の 3 件）: 国税庁サイトへの取得が配信網に拒否されたとき（`nta-scraper.test.ts` は `NtaFetchError`、`handlers.test.ts` は応答の `error` に `HTTP 403` を含み、`detail` か取得の記録で拒否と分かるとき）は、vitest の `context.skip()` で skip し、理由と `x-amz-cf-id` を標準エラー出力に出す。拒否でない失敗は今までどおり失敗にする。`handlers.test.ts` の 3 件で拒否と見分ける方法は、ツールの応答に配信網の情報が無い（この差分の外で見つけたこと 2）ので、テストの中で `fetch` を包んで最後の応答のヘッダーを見るか、`fetchNtaPage` を直接呼んで先に確かめるかを Test Designer が決める
- 受入テスト（Test Designer）。新しいファイル `src/services/spec-20261215-canary-cdn-blocked.test.ts`（`fetchImpl` で応答を差し替える。国税庁サイトには取りに行かない）:
  - 008: 403・`server: CloudFront`・`x-cache: Error from cloudfront`・`x-amz-cf-id: abc` で拒否と判定し、`blocked` が `{ server: 'CloudFront', xCache: 'Error from cloudfront', cfId: 'abc' }`。403・`server: Apache` は拒否でない。`server: cloudfront`（小文字）も拒否。ヘッダーが `server` だけなら `xCache`・`cfId` は `null`
  - 009: 9 件のうち 2 件を拒否・7 件を 200 にして `ok: 7`・`fail: 0`・`blocked: 2`、拒否の 2 件の `status` と `error` と `blocked`、`ok`・`fail` の結果に `blocked` が無いこと。CLI の終了コード（`--strict` で `fail` 0・`blocked` 2 → 2、`fail` 1・`blocked` 1 → 1、`--strict` 無し → 0）とまとめの行は、`src/cli.ts` の関数を呼ぶか子プロセスで確かめる（どちらにするかは Test Designer が決める）
  - 010: menu.htm を拒否にして `menuStatus: 'blocked'`・`entries: []`・`menuEntryCount: 0`・`driftCount: 0`・`blocked` の 3 項目。menu.htm を 200 にして `menuStatus: 'ok'` で `blocked` が無いこと。menu.htm を 403・`server: Apache` にすると今までどおり投げること
- 既存のテストで期待値を直すもの（2026-12-15 JST に `grep -rn "HealthCheckResult\|BaselineDriftResult\|status: 'fail'" src --include=*.test.ts` で探す）: `baseline-drift.test.ts` が `BaselineDriftResult` の全体を `toEqual` で比べていれば `menuStatus: 'ok'` を足す。Coder ではなく Test Designer が直す

## publish の前の確認

1. 受入テストが `npm test` で通り、`npm run check` が通る。作業コピーで `npm run build` する
2. shuji の Mac で `node ./dist/index.js --health-check --strict` を実行し、9 件とも `ok`、まとめの行が `[health-check] 9/9 OK, fail=0, blocked=0 (<秒>s)`、終了コード 0 であること。`node ./dist/index.js --check-baseline-drift` の JSON に `menuStatus: "ok"` があること
3. 実装ブランチで Canary を workflow_dispatch で実行し、拒否されたジョブが警告で終わること、summary に `blocked`（`x-amz-cf-id` を含む）が出ることを確かめる。拒否が起きなかったら、そう書く。拒否されたときの応答の `server` が実際に `CloudFront` であることを、ここで初めて確かめる（下の「確かめていない点」1）
4. 結果を実装 PR の本文に書く

## 取り込みのとき（Publisher）

- ADDED の 008・009・010 を、`specs/current/cli_health_check/spec.md` の「できること」の末尾（007 の後）に足す。差分の spec.md の冒頭の指示どおりに、「関連する Issue」の追記、「入力」の `--strict` の行、「処理の流れ」の図、「未決」の 1・2 を書き換える
- current の spec.md の front matter と本文には、この差分の承認を書き足さない（AGENTS.md の「承認の記録」）
- この差分のフォルダーを `specs/releases/v0.28.0/20261215-canary-cdn-blocked/` へ移し（`git mv`）、この proposal.md の「状態」を「取り込み済み（v0.28.0）」にする
- 移した後、`specs/changes/` が空（`.gitkeep` だけ）であること、`npx spec-ids check` と `npx spec-ids pr-scope` が通ること、`npx spec-ids history cli_health_check` にこの差分が v0.28.0 で出ることを確かめる
- CHANGELOG の 0.28.0 に閉じる Issue（#167）を書く

## 人が判断すること

1. **拒否の見分け方（008）。** 案は (A) 403 かつ `server: CloudFront` / (B) 403 ならすべて / (C) 403 かつ `x-cache: Error from cloudfront`。B は、元のサーバーが返した 403（ページの権限の変更など、本当のサイトの変化）まで隠す。C は、CloudFront が元のサーバーのエラー応答を中継したときにも `x-cache: Error from cloudfront` が付くとされるので、A より広く当たる。**勧める: A**（ただし実際の拒否の応答の `server` は未確認。publish の前の確認 3 で確かめ、違えば差分を出し直す）
2. **`--strict` の終了コード（009・010）。** 案は (A) 拒否だけなら 2 / (B) 拒否は数えず 0 / (C) 今までどおり 1。A は、終了コードだけで「サイトの変化」と「拒否」を分けられ、workflow が拒否だけを警告にできる。B は、拒否が続いても workflow が気づかない。C は、今の問題が残る。**勧める: A**
3. **`--check-baseline-drift` を `--strict` 無しで使う workflow の扱い。** 案は (A) `--strict` を付けないまま、JSON の `menuStatus` を見て警告にする / (B) `--strict` を付けて終了コードで見る（`generation-drift` でもジョブが落ちるようになる。今の workflow のコメントは、`generation-drift` を警告にしたいので `--strict` を付けないと書いている）。**勧める: A**
4. **拒否の状態の名前。** `--health-check` の `status: "blocked"`、`--check-baseline-drift` の `menuStatus: "blocked"`、根拠の項目 `blocked`（`server`・`xCache`・`cfId`）。項目の名前は、今の JSON の書き方（`ranAt`・`menuEntryCount` などの camelCase）に合わせた。**勧める: このまま**
5. **版。** 案は (A) 0.28.0（minor。CLI の結果の JSON に値と項目が増え、`--strict` の終了コードに 2 が増える） / (B) 0.27.2（patch）。`--health-check --strict` の終了コードを `== 1` で見ている呼び出し側は、拒否だけのときに 2 を受け取る。**勧める: A**
6. **`INTEGRATION=1` のテストの skip。** 案は (A) 拒否のときは skip して理由を出す / (B) 拒否でも失敗のまま（workflow の `integration` ジョブだけ `continue-on-error` にする）。B は、本当の失敗も見えにくくなる。**勧める: A**
7. **承認日と PR 番号。** この proposal.md の front matter の `approved:`（`YYYY-MM-DD`、JST）と `pr:`（`#` を付けない番号）を、shuji がマージの前にこのブランチで書く

## 確かめた値

| 何を | 結果 | いつ・どうやって | 使った仕様 ID |
| --- | --- | --- | --- |
| 起点 | main `8018641`、origin の main と同じ。`specs/changes/` は空 | 2026-12-15 JST、`git ls-remote` と `ls specs/changes/` | — |
| Canary の実行の結果 | #167 の表のとおり。前の 7 週は成功 | 2026-12-15 JST、GitHub API（`actions/workflows/canary.yml/runs`、`check-runs/<id>/annotations`） | なぜ変えるか |
| `integration` の失敗 | 4 件とも 403。`INTEGRATION=1` で取りに行くテストの全部 | 同上と、`src/services/nta-scraper.test.ts`・`src/tools/handlers.test.ts` を読んだ | 実装の変更 |
| 同じ URL で結果が分かれる | attempt 1 で、`health-check` はタックスアンサー 6101 と質疑応答事例 shohi/02/19 を取得でき、`integration` は同じ 2 つで 403 | 同上と、`src/services/health-check.ts` の `CANARY_TARGETS` を読んだ | 008 |
| shuji の Mac からの取得 | `--health-check --strict` は 9 件とも `ok`。curl で `shohi/01/01.htm`・`menu.htm` は 200 | 2026-12-15 08:56〜09:40 JST、device の shell | なぜ変えるか |
| 国税庁サイトの配信 | 応答に `via: 1.1 ….cloudfront.net (CloudFront)`、`x-amz-cf-pop: NRT20-P8`、`server: Apache`（元のサーバーが返した 200） | 2026-12-15 JST、curl の `-I`（menu.htm） | 008 |
| 今の 403 の扱い | 上の「今の動き」の表 | `src/` を読んだ | 008・009・010 |
| 新しい ID | `SPEC-NTA-CLI-HEALTH-CHECK-008`〜`010` | 2026-12-15 JST、`npx spec-ids next cli_health_check --count 3` | — |
| houki-research-skill | `--health-check`・`--check-baseline-drift` の記述は無い | 2026-12-15 JST、grep | 互換性 |

## 確かめていない点

1. **配信網が拒否したときの応答のヘッダー。** GitHub Actions の実行環境で受けた 403 の `server`・`x-cache` を見ていない（ジョブのログは認証なしで読めず、今の実装はヘッダーを残さない）。CloudFront と AWS WAF が自分で返す応答は `server: CloudFront` になるという理解で 008 を書いた。publish の前の確認 3 で確かめる
2. `--check-baseline-drift` の失敗の中身。annotations は終了コード 1 だけで、menu.htm の 403 だったかはログを見ていない（同じ時刻に `integration` が 403 を受けていることからの推定）
3. 拒否が IP の範囲によるのか、要求の回数によるのか

## この差分の外で見つけたこと

1. **監視を拒否されない場所で続けること（#167 の 5）。** この差分で Canary の誤った失敗は止まるが、拒否が続くと、拒否されたジョブは何も確かめていないことになる。shuji の Mac の self-hosted runner か定期タスクで `--health-check --strict` と `--check-baseline-drift` を週 1 回実行するかは、別に決める
2. **MCP のツールが受けた 403。** `nta_get_*` などが国税庁サイトの 403 を受けたときは `SOURCE_API_ERROR`・`retryable: false` で、`hint` は「国税庁サイトがこの要求を受け付けなかった」（SPEC-NTA-COMMON-ERRORS-018）。配信網の拒否も同じ応答で、利用者の回線によっては同じことが起きうる。`detail` に配信網の拒否であることを書くかは、COMMON-ERRORS の別の差分にする
3. **workflow の Node.js 20 の警告。** Canary と CI の annotations に、`actions/checkout@v4`・`actions/setup-node@v4` が Node.js 20 を対象にしているという警告が出ている。この差分では扱わない
