# Changelog

All notable changes to this project will be documented in this file.

Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [0.29.0] - 2026-12-22

閉じる Issue: #172

### Changed

- `nta_inspect_pdf_meta` の `next_actions` に、添付 PDF ごとの呼び出し例を入れるようにしました（#172、SPEC-NTA-INSPECT-PDF-META-009）。0.28.1 までは `kind` ごとに先頭の PDF の 1 件だけで、改正通達の別紙 1〜3 のように同じ種別の PDF が複数あると、別紙 2 以降の呼び出し例がありませんでした。順は `attachedPdfs` と同じです
  - 汎用の `read_pdf` は今までどおり最後の 1 件で、`example` は先頭の PDF のままです。PDF が 2 件以上あるときは、ほかの PDF の URL（保存済みならパス）に差し替えて読むよう `reason` に書きます
  - 件数に上限は設けていません

### 互換性

| 場面 | 0.28.1 | 0.29.0 |
| --- | --- | --- |
| 同じ `kind` の PDF が複数ある文書の `next_actions` | `kind` ごとに先頭の PDF の 1 件 | PDF ごとに 1 件 |
| `next_actions` の件数 | 含まれる `kind` の数 + 1 | `attachedPdfs` の件数 + 1 |
| `kind` の違う PDF が 1 件ずつの文書 | — | 変わりません |

## [0.28.1] - 2026-12-21

### Changed

- 版を上げる `npm version <patch|minor|major>` で、`server.json`（MCP レジストリに登録する版。`version` と `packages[].version`）と `.claude-plugin/plugin.json` の `version` も同じ版にし、同じコミットに入れるようにしました（`package.json` の `version` スクリプトから `scripts/sync-version.mjs` を呼ぶ）。0.28.0 では `server.json` だけが 0.27.1 のまま残り、`mcp-publisher publish` が重複した版として断られていました。CI の lint ジョブでは `node scripts/sync-version.mjs --check` で 3 つのファイルの版がそろっているかを確かめます。npm で配布する中身（`dist/`）は変わりません

### Fixed

- `nta_inspect_pdf_meta` の `next_actions[].example` を、pdf-reader-mcp 0.39.0 以降の引数名にしました（SPEC-NTA-INSPECT-PDF-META-009・012・014）。保存した PDF は `{ filePath }`（0.28.0 までは `{ file_path }`）、保存していない新旧対照表は `{ url, splitColumns: 2 }`（0.28.0 までは `{ url, split_columns: 2 }`）です。pdf-reader-mcp は 0.41.0 から古い名前の呼び出しを `INVALID_ARGUMENT` で断るため、0.28.0 までの例をそのまま渡すと 1 回目が必ず失敗していました
  - pdf-reader-mcp 0.38.0 以前は新しい名前を受け付けません。pdf-reader-mcp を 0.39.0 以降にしてください
  - `reason` の文、`nta_get_*` の Markdown の「添付 PDF」節の先頭の案内、tools/list の `nta_inspect_pdf_meta` の説明も新しい名前にしました。tools/list の説明には、保存した `unknown` の PDF に返す `summarize` も書き足しました

### 互換性

| 場面 | 0.28.0 | 0.28.1 |
| --- | --- | --- |
| 保存していない新旧対照表の `next_actions[].example` | `{ url, split_columns: 2 }` | `{ url, splitColumns: 2 }` |
| 保存した PDF の `next_actions[].example` | `{ file_path: <path> }` | `{ filePath: <path> }` |
| pdf-reader-mcp 0.41.0 以降にそのまま渡したとき | `INVALID_ARGUMENT`（`RENAMED_ARGUMENT`） | 通る |
| pdf-reader-mcp 0.38.0 以前にそのまま渡したとき | 通る | 断られる（`filePath`・`splitColumns` を知らない） |

## [0.28.0] - 2026-12-15

閉じる Issue: #167

### Changed

- `--health-check` と `--check-baseline-drift` は、国税庁サイトへの取得が HTTP 403 で、応答の `server` が `CloudFront` のとき、配信網に拒否された取得として扱うようにしました（#167、SPEC-NTA-CLI-HEALTH-CHECK-008）。GitHub Actions の実行環境の IP の一部が拒否され、Canary が国税庁サイトの変化と関係なく落ちていたためです。根拠として応答のヘッダー `server`・`x-cache`・`x-amz-cf-id` を結果の `blocked` に残します
  - `--health-check`: 拒否された代表ページは `status: "blocked"` になり、結果の JSON の `blocked` に件数が入ります。まとめの行は `[health-check] <ok>/9 OK, fail=<fail>, blocked=<blocked> (<秒>s)` です。`--strict` では、`fail` が 0 で `blocked` が 1 件以上なら終了コード 2 で終わります（0.27.1 までは `status: "fail"` で終了コード 1。SPEC-NTA-CLI-HEALTH-CHECK-009）
  - `--check-baseline-drift`: 結果の JSON に `menuStatus`（`ok` / `blocked`）を付けます。menu.htm の取得が拒否されたときは、判定せずに `menuStatus: "blocked"` を出して終わり、`--strict` 付きなら終了コード 2、無ければ 0 です（0.27.1 までは例外で終わり、`--strict` が無くても終了コード 1。SPEC-NTA-CLI-HEALTH-CHECK-010）
- Canary の workflow は、拒否だけのときはジョブを失敗にせず、警告とジョブの summary に書くようにしました。`INTEGRATION=1` のテストは、配信網に拒否された 403 のときは skip します
- `--health-check --strict` と `--check-baseline-drift --strict` は、終了コードを `process.exit` ではなく `process.exitCode` で返すようにしました。標準出力の JSON を出し切ってから終わります。終了コードの値は上のとおりです

### 互換性

| 場面 | 0.27.1 | 0.28.0 |
| --- | --- | --- |
| `--health-check` で代表ページの取得が 403・`server: CloudFront` | `status: "fail"`、`--strict` で終了コード 1 | `status: "blocked"` と `blocked`（ヘッダー 3 項目）、最上位の `blocked` に件数、`--strict` で `fail` が 0 なら終了コード 2 |
| `--health-check` の結果の JSON | `ok`・`fail` | `ok`・`fail`・`blocked` |
| `--health-check` のまとめの行 | `[health-check] <ok>/9 OK (<秒>s)` | `[health-check] <ok>/9 OK, fail=<fail>, blocked=<blocked> (<秒>s)` |
| `--check-baseline-drift` で menu.htm の取得が 403・`server: CloudFront` | 例外（`fatal error`）、JSON 無し、終了コード 1 | `menuStatus: "blocked"` の JSON、`--strict` で終了コード 2、無ければ 0 |
| `--check-baseline-drift` の結果の JSON | `menuStatus` 無し | `menuStatus`（`ok` / `blocked`）を常に付ける |

`--health-check --strict` の終了コードを `!= 0` で見ている呼び出し側（README の cron の例など）は、拒否だけのときも今までどおり 0 以外を受け取ります。`== 1` で見ている呼び出し側は、拒否だけのときに 1 でなく 2 を受け取ります。

## [0.27.1] - 2026-10-12

**patch リリース** — `nta_get_tsutatsu` で、bulk download 済みの通達に求めた条項が無いとき（`ARTICLE_NOT_FOUND`、DB の経路）の `hint` と `next_actions` を、国税庁サイトの経路（候補ページのどれにも条項が無いとき）と同じ組み立てにした。あわせて、`ARTICLE_NOT_FOUND` で `available_clauses`（最大 50 件）を返すときに、一覧の元になった条項の総数を `available_clauses_total` に付け、50 件で切れたことを `hint` に書くようにした（#164）。仕様 PR は #PR-SPEC（差分 `20261012-tsutatsu-db-not-found-guide`。SPEC-NTA-GET-TSUTATSU-005・010・SPEC-NTA-DB-SCHEMA-027 を変え、SPEC-NTA-GET-TSUTATSU-019 を足した）。`code`・`error` と既存のフィールドは変えていない。DB のスキーマの版は 12 のまま。

閉じる Issue: #164

### Fixed

- `nta_get_tsutatsu` で、bulk download 済みの通達に求めた条項が無いとき（`ARTICLE_NOT_FOUND`、DB の経路）の `hint` と `next_actions` を、国税庁サイトの経路（候補ページのどれにも条項が無いとき）と同じ組み立てにしました（#164、SPEC-NTA-GET-TSUTATSU-005）。`hint` にはその通達の番号の形と `nta_search_tsutatsu` での検索、`npx -y @shuji-bonji/houki-nta-mcp@latest --bulk-download --tsutatsu="<正式名>"`（DB の場所を環境変数で決めているときはその変数を前に付けた形。SPEC-NTA-DB-SCHEMA-027）を書き、`next_actions` に `nta_search_tsutatsu` と `cli_bulk_download` の 2 件を入れます。0.27.0 までは `hint` がフラグだけ（`` `--bulk-download` で再取得してください ``）で、`next_actions` がありませんでした。基本通達 4 種以外の通達の条項が DB に残っているとき（0.23.x 以前に投入した DB）は、投入のフラグ `--tsutatsu` が 4 種しか受け付けないので、`hint` にその旨を書き、`next_actions` は `nta_search_tsutatsu` の 1 件です
- `nta_get_tsutatsu` の `ARTICLE_NOT_FOUND` で `available_clauses`（最大 50 件）を返すとき、一覧の元になった条項の総数を `available_clauses_total` に付け、50 件を超えたときは `hint` の末尾に `available_clauses は先頭 50 件です（全 N 件）` と書くようにしました（#164、SPEC-NTA-GET-TSUTATSU-019）。DB の経路（SPEC-NTA-GET-TSUTATSU-005）では DB にあるその通達の条項の数、国税庁サイトの経路（SPEC-NTA-GET-TSUTATSU-010）では取得した候補ページにある条項の数です。0.27.0 までは、一覧が全件か途中までかを応答から読み取れませんでした

### Changed

- CI の `pr-scope` を、`.github/scripts/check-pr-scope.mjs` のコピーから、`@shuji-bonji/spec-ids` 0.4.0 のサブコマンド `npx spec-ids pr-scope` に替えました（[shuji-bonji/spec-ids#9](https://github.com/shuji-bonji/spec-ids/issues/9)）。コピーとそのテスト（`check-pr-scope.test.mjs`）は消しました。判定はコピーと次の 3 点で変わります
  - `specs/{current,changes,releases}/.gitkeep` は、どの種類の PR で足しても消しても止めません
  - 実装 PR で、取り込み済み（`specs/releases/<tag>/` に同じ `<id>` がある）差分の `specs/changes/<id>/` の残りを消すことを通します
  - 仕様 PR で `specs/changes/` の proposal.md を `spec-ids migrate` の形に書き換えることを通す例外は、無くなりました（`specs/changes/` は空なので、今当たる proposal.md はありません）
- 開発用の依存 `@shuji-bonji/spec-ids` を `^0.4.0` にしました。npm で配布する中身（`dist/`）は変わりません

## [0.27.0] - 2026-10-09

**minor リリース** — ローカル DB の置き場所のフォルダー（またはパスの途中のフォルダー）に入る権限が無いとき、DB を「ファイルが無い」ではなく「開けない」と判定するようにした（#154）。0.26.0 でそろえた開けない DB の扱いが、この場面でもすべての入口で働く。あわせて、`nta_get_tsutatsu` がライブ取得に対応していない通達（`電帳法取通` など）に、実行すると引数の誤りで止まる投入のコマンドを案内していたのをやめ、今は取り込めないことを返すようにした（#155）。仕様 PR は #160（差分 `20261009-db-folder-access-and-tsutatsu-guide`）と #157（差分 `20261009-inspect-pdf-meta-qa-jirei`、仕様の文だけ）。DB のスキーマの版は 12 のまま。

閉じる Issue: #154 #155 #156

### 互換性

- ローカル DB の置き場所のフォルダー（またはパスの途中のフォルダー）に入る権限が無いとき、DB を「開けない」と判定するようになりました（#154）。0.26.x では「ファイルが無い」と判定していました。`--status` と `--refresh-stale=<日数>` は `[ERROR] DB を開けません: EACCES: パスの途中のフォルダーに入る権限がありません (<フォルダー>)` を出して終了コード 1 で終わります（0.26.x では「DB がまだありません」で終了コード 0）。読むだけのツールは `hint` が `ローカル DB（<パス>）を開けません。` で始まり、`retryable: false` と `detail.cause` が付き、投入の案内（`cli_bulk_download`）は付きません。書き戻す 3 ツールは国税庁サイトから取って返し、MCP サーバーのログに `warn` の行を出します
- `nta_get_tsutatsu` で、ライブ取得に対応していない通達（`電帳法取通` など、基本通達 4 種以外）を求めたとき、`hint` は「今は取り込めない」ことを書き、`next_actions` の `cli_bulk_download` を外しました（#155）。0.26.x の案内のコマンド（`--bulk-download --tsutatsu="<正式名>"`）は、`--tsutatsu` が基本通達 4 種しか受け付けないため、実行すると終了コード 2 で止まっていました。ローカル DB を開けないときも同じ応答です

| 場面 | 0.26.x | 0.27.0 |
| --- | --- | --- |
| 置き場所のフォルダーに入る権限が無いときの `--status` | `  (DB がまだありません — …)`、終了コード 0 | `[ERROR] DB を開けません: EACCES: パスの途中のフォルダーに入る権限がありません (<フォルダー>)`、終了コード 1 |
| 同じ場面の `--refresh-stale=<日数>`（一覧） | `[refresh-stale] DB がまだありません (…)` と `[]`、終了コード 0 | 同じ `[ERROR]` の文、終了コード 1 |
| 同じ場面の `--refresh-stale=<日数> --apply` | `[ERROR] DB がまだありません (…)`、終了コード 1 | 同じ `[ERROR]` の文、終了コード 1 |
| 同じ場面の投入のフラグ | `[ERROR] DB を開けません: unable to open database file`（パスの途中のフォルダーに入れないときは `EACCES: permission denied, mkdir '…'`）、終了コード 1 | 同じ `[ERROR]` の文、終了コード 1。国税庁サイトに取りに行く前に止まるのは同じ |
| 同じ場面の読むだけのツール | `hint` はファイルが無いときの文、`next_actions` は `cli_bulk_download` | `hint` は `ローカル DB（<パス>）を開けません。…`、`retryable: false`、`detail.cause` は `EACCES: …`、`next_actions` は付かない（ほかの action があれば残る）。`code`・`error` は同じ |
| 同じ場面の書き戻す 3 ツール | 国税庁サイトから取って返し、DB に書こうとして書けない（ログは出ない） | 国税庁サイトから取って返し、DB に書かない。ログに `warn` の行 |
| `nta_get_tsutatsu` でライブ取得に対応していない通達（`電帳法取通` など） | `hint` は ``先に `<コマンド>` を実行して DB に投入してください。``、`next_actions` は `cli_bulk_download`（実行すると終了コード 2） | `hint` は `この通達（<正式名>）は、今は取り込めません。…`、`next_actions` は付かない |
| 同じ通達で DB を開けないとき | 029 の開けないときの応答（`retryable: false`、`detail.cause`） | 上と同じ応答（`retryable`・`detail` は付かない）。ログに `warn` の行 |

### Changed

- **置き場所のフォルダーに入る権限が無い DB を「開けない」と判定する**（#154、SPEC-NTA-DB-SCHEMA-021・029・030、SPEC-NTA-CLI-STATUS-004・007、SPEC-NTA-COMMON-ERRORS-006）: 開く前の判定（`probeDbState`）で、DB のファイルが見つからないときに DB のパスの情報を読み、`EACCES` なら「開けない」にする。開けない理由の文は `EACCES: パスの途中のフォルダーに入る権限がありません (<フォルダー>)`。`<フォルダー>` は DB のパスを上にたどって、あることを確かめられた最も深いフォルダー。MCP の応答の `detail.cause` ではホームディレクトリの部分を `~` にする。入口ごとの扱いは 0.26.0 の開けない DB と同じ。フォルダーに入れて書く権限だけが無いときと、`EACCES` 以外の例外のときは今までどおり
- **ライブ取得に対応していない通達に、実行できない投入のコマンドを案内しない**（#155、SPEC-NTA-GET-TSUTATSU-007、SPEC-NTA-DB-SCHEMA-027・030）: `hint` を `この通達（<正式名>）は、今は取り込めません。国税庁サイトから取れるのも、投入のフラグ（--bulk-download の --tsutatsu）で DB に入れられるのも、基本通達 4 種（消費税法基本通達・所得税基本通達・法人税基本通達・相続税法基本通達）だけです` にし、`next_actions` を付けない。DB の状態によらず同じ応答にする（DB を開けないことは `warn` の行で残る）。`code`・`error`・`supported_for_live`・`resolved` は変えていない。基本通達 4 種で候補ページに条項が無いとき（SPEC-NTA-GET-TSUTATSU-010）の案内は変えていない

### Docs

- README の「取得ツールが DB をどう使うか」「検索が 0 件のとき」の `hint` の先頭の表、`--status` の説明、「対応通達（4 種）」と、`docs/DATABASE.md` の「DB を開けないとき」に、入る権限の無いフォルダーの扱いと、4 種以外の通達を取り込めないことを書いた
- 仕様の `search_rules` の SPEC-NTA-SEARCH-RULES-015 の `docId` の説明に、`nta_inspect_pdf_meta` に渡せるのは 4 種別の文書だけと書いた（#156。振る舞いは変わらない）。`nta_inspect_pdf_meta` と `db_schema` の仕様からは、`inputSchema` が受け付けない `docType: "qa-jirei"` の行と例を外した（仕様 PR #157）

### Tests

- 仕様の差分 `20261009-db-folder-access-and-tsutatsu-guide` の受入テスト（`src/spec-20261009-db-folder-access.test.ts` 29 件、`src/tools/spec-20261009-db-folder-access-and-tsutatsu-guide.test.ts` 67 件）を足した。入る権限の無いフォルダーは 4 つの場面（`chmod 000` のフォルダーの中に DB がある・無い、パスの途中のフォルダーに入れない、`chmod 444` のフォルダー）で作り、root で走るときは飛ばす。後片付けでフォルダーの権限を戻す
- SPEC-NTA-GET-TSUTATSU-007 と SPEC-NTA-DB-SCHEMA-030 の 007 の扱いの変更に合わせ、`src/tools/handlers.test.ts` の 1 件と `src/tools/spec-20261006-db-failure-paths.test.ts` の 6 件の期待値を 0.27.0 の文に直した
- `nta_inspect_pdf_meta` のハンドラーを `docType: "qa-jirei"` で直接呼んでいた受入テスト 4 か所を、仕様の例にそろえて `tax-answer` の `6101` に置き換えた（#156。`inspectTypes` の `qa-jirei` の行は `tax-answer` の行と同じになるので外した）

## [0.26.0] - 2026-10-07

**minor リリース** — ローカル DB を開けないとき（SQLite でないファイル、フォルダー、パスの途中が普通のファイル、DB のファイルを読む権限が無い）に、読むだけのツールが不具合の報告を求める `INTERNAL_ERROR` を返していたのを、「DB に 1 件も無い」ときの code と、DB のパスと確かめることを書いた `hint` に変えた（#144）。書き戻す 3 ツールは、DB を使わずに国税庁サイトから取って返す。あわせて、`--bulk-download-tax-answer` がタックスアンサーの索引を DB に保存できなくても記事の取り込みを続けるようにした（#145）。仕様 PR は #152（差分 `20261006-db-failure-paths`）。DB のスキーマの版は 12 のまま。

閉じる Issue: #144 #145

### 互換性

- ローカル DB を開けないとき（SQLite でないファイル、フォルダー、パスの途中が普通のファイル、DB のファイルを読む権限が無い）、読むだけのツールの `code` が `INTERNAL_ERROR` から `DOC_NOT_FOUND`（`nta_search_tsutatsu` は `TSUTATSU_NOT_FOUND`）に変わります（#144）。`hint` は `ローカル DB（<パス>）を開けません。` で始まり、確かめることと `--status` のコマンドを書きます。開けない理由の文は今までどおり `detail.cause` に入ります（ホームディレクトリの部分は `~`）。`retryable: false` は変わりません。`code` が `INTERNAL_ERROR` かどうかで DB の不具合を見分けていたスクリプトは、`hint` の先頭（`ローカル DB（…）を開けません`）で見分けるように直してください
- 同じとき、`nta_get_tsutatsu`・`nta_get_qa`・`nta_get_tax_answer` は `INTERNAL_ERROR` を返さず、DB を使わずに国税庁サイトから取って返します。取った内容は DB に書かず、MCP サーバーのログに `warn` の行を出します
- `--bulk-download-tax-answer` は、タックスアンサーの索引を DB に保存できないとき、止まらずに記事の取り込みを続け、`[WARN]` の行を出して終了コード 0 で終わります（#145）。0.25.x では記事を 1 件も取らずに終了コード 1 で終わっていました

| 場面 | 0.25.x | 0.26.0 |
| --- | --- | --- |
| DB を開けないときの読むだけのツール（検索 6 ツール、`nta_get_kaisei_tsutatsu`・`nta_get_jimu_unei`・`nta_get_bunshokaitou`、`nta_inspect_pdf_meta`）の `code` | `INTERNAL_ERROR` | `DOC_NOT_FOUND`（`nta_search_tsutatsu` は `TSUTATSU_NOT_FOUND`） |
| 同じ場面の `error` | `内部エラーが発生しました: <例外の文>` | 各ツールの「DB に 1 件も無い」ときの文（例: `ローカル DB に質疑応答事例が 1 件も無いため、検索できません（「該当なし」という結果ではありません）`） |
| 同じ場面の `hint` | `バグの可能性があります。再現手順を添えて GitHub issue でご報告ください` | ``ローカル DB（<パス>）を開けません。…。`npx -y @shuji-bonji/houki-nta-mcp@latest --status` を実行すると、開けない理由が出ます``（環境変数で起動したときは前に変数が付く） |
| 同じ場面の `detail.cause` | 例外の文（ホームディレクトリを含む絶対パスが入ることがある） | `--status` の `[ERROR] DB を開けません: ` の後と同じ文。ホームディレクトリの部分は `~` |
| 同じ場面の `retryable`・`next_actions` | `retryable: false`、`next_actions` は無い | 同じ（`retryable: false`、`cli_bulk_download` は入らない） |
| DB を開けないときの `nta_get_tsutatsu`・`nta_get_qa`・`nta_get_tax_answer` | 国税庁サイトに取りに行かずに `INTERNAL_ERROR` | DB を使わずに国税庁サイトから取って返す（`source: "live"`）。DB には書かない。MCP サーバーのログに `warn` の行。ライブ取得に対応していない通達は `TSUTATSU_NOT_FOUND` と上の `hint` |
| `--bulk-download-tax-answer` で索引を保存できないとき | 記事を取らずに止まり、`fatal error` のログで終了コード 1 | 記事の取り込みを続け、標準エラー出力に `[WARN] タックスアンサーの索引を DB に保存できませんでした（…）: <文>。記事の取り込みは続けます`。終了コード 0 |
| `--bulk-download-everything` で同じとき | `(5/6) タックスアンサー 失敗: <文>` を出してタックスアンサーを飛ばす | タックスアンサーを取り込み、同じ `[WARN]` の行を出す |

### Changed

- **ローカル DB を開けないときの読むだけのツールの応答を、「DB に 1 件も無い」ときの code にした**（#144、SPEC-NTA-DB-SCHEMA-029・021、SPEC-NTA-COMMON-ERRORS-006、SPEC-NTA-SEARCH-TSUTATSU-003・SEARCH-QA-001・SEARCH-TAX-ANSWER-001・SEARCH-KAISEI-TSUTATSU-001・SEARCH-JIMU-UNEI-001・SEARCH-BUNSHOKAITOU-001・GET-KAISEI-TSUTATSU-001・GET-JIMU-UNEI-001・GET-BUNSHOKAITOU-002・INSPECT-PDF-META-001）: 開く前の判定（`probeDbState`）で開けないときは、空の DB を引いた応答にし、`hint` を開けないときの文（パス・確かめる 4 つ・MCP サーバーと同じ DB の場所の設定を付けた `--status` のコマンド）、`retryable: false`、`detail.cause`（`--status` と同じ文。ホームディレクトリは `~`）にする。`next_actions` に `cli_bulk_download` は入れない。`error` は変えていない。開けた後の SQL の失敗は今までどおり `INTERNAL_ERROR`
- **ローカル DB を開けないとき、書き戻す 3 ツールが国税庁サイトから取って返す**（#144、SPEC-NTA-DB-SCHEMA-030、SPEC-NTA-GET-TSUTATSU-007・010）: DB に何も入っていないものとして国税庁サイトから取り、DB には書かない（目次とタックスアンサーの索引も保存しない）。呼び出しごとに MCP サーバーのログに `warn`（`scope` はツール名、`meta` は `db_path` と `cause`）を 1 行出す。取りに行く先の無い通達は `TSUTATSU_NOT_FOUND` に開けないときの `hint` を付け、候補ページに条項が無いときは `--bulk-download` を案内しない。国税庁サイトとの通信の失敗・ページが無い・解析の失敗の応答は今までどおり

### Fixed

- **`--bulk-download-tax-answer` が、タックスアンサーの索引を DB に保存できないと記事を 1 件も取らずに止まっていた**（#145、SPEC-NTA-CLI-BULK-DOWNLOAD-014、SPEC-NTA-DB-SCHEMA-025）: 保存の失敗を受け取り、標準エラー出力に `[WARN] タックスアンサーの索引を DB に保存できませんでした（表: <表の名前>、DB: <DB の場所>）: <エラーの文>。記事の取り込みは続けます` を出して記事の取り込みを続ける。2 つのテーブルの行は前のまま。終了コードは保存できたときと同じ。`--bulk-download-everything` でもタックスアンサーの段は失敗にならない。標準出力の結果の JSON は変えていない

### Docs

- README の「検索が 0 件のとき」の `hint` の先頭の表、「エラー応答」の表、「取得ツールが DB をどう使うか」に、DB を開けないときの扱いを書いた。`docs/DATABASE.md` の「DB ファイルの場所」とタックスアンサーの索引の節にも書いた

### Tests

- 仕様の差分 `20261006-db-failure-paths` の受入テスト（`src/tools/spec-20261006-db-failure-paths.test.ts` 125 件、`src/spec-20261006-db-failure-paths.test.ts` 8 件）を足した。ADDED 2（DB-SCHEMA-030、CLI-BULK-DOWNLOAD-014）・MODIFIED 17 の ID を確かめる。開けない DB は 4 つの場面で作り、読む権限が無いファイル（`chmod 000`）の場面は root で走るときに飛ばす。既存のテストは変えていない

## [0.25.1] - 2026-10-05

**patch リリース** — `nta_get_tax_answer` の `sections` が、国税庁のページの小見出し h3 を落とし、その段落を上の h2 の節にまとめていたのを直した（#147）。節を h2 と h3 の見出しごとに切り、各節に見出しの段 `level` を足す。応答のフィールドは足すだけで、消す・名前を変えるものは無い。DB のスキーマの版は 12 のまま。仕様 PR は #149（差分 `20261005-tax-answer-h3-sections`）と #148（差分 `20261005-tax-answer-018-example`、仕様の文だけ）。

閉じる Issue: #147 #146

0.25.1 から、`nta_get_tax_answer` はタックスアンサーのページの小見出し（h3）も節として返し、`taxAnswer.sections` の各要素に見出しの段 `level`（h2 は `2`、h3 は `3`）を付けます。markdown では h3 の節を `### ` で書きます。0.25.0 までは小見出しの文字列が落ち、その段落が上の見出しの節に続けて入っていました。取り込み済みの DB の行は、次のコマンドで入れ直すまで以前の分け方のまま返ります（`level` はすべて `2`）。国税庁のページが変わっていない記事は、`--refresh` を付けないと取り直されません。

```bash
npx -y @shuji-bonji/houki-nta-mcp@latest --bulk-download-tax-answer --refresh
```

約 750 件を 1 件ずつ取るので、15 分ほどかかります。多くの記事の本文が変わるため、終わりに「構造変質の疑い」の `⚠ health warning:` が 1 回出ますが、この入れ直しでは想定どおりです。

### 互換性

| 場面 | 0.25.0 | 0.25.1 |
| --- | --- | --- |
| json の `taxAnswer.sections` の要素 | `heading`・`paragraphs` | `heading`・`paragraphs`・`level`（h2 は `2`、h3 は `3`）。キーを足すだけ |
| h3 の小見出しのあるページを国税庁サイトから取る | h3 の見出しの文字列が落ち、その段落は上の h2 の節に続く | h3 ごとに節ができる（`sections` の要素が増える） |
| h2 の直後に h3 が続くページ | h2 の節に、下の h3 の段落がすべて入る | h2 の節は `paragraphs: []`、段落は各 h3 の節に入る |
| markdown の応答 | h2 の `## ` だけ | h2 の節は `## `、h3 の節は `### ` |
| 0.25.0 以前に DB に入れた行 | — | 各節に `level: 2` を補って返す。節の分け方は入れ直すまで 0.25.0 のまま |
| 検索ツールの結果（入れ直した行） | — | h3 の見出しの語で当たる、`snippet`・`score` が変わることがある |
| `--bulk-download-tax-answer --refresh` の 1 回目 | — | 多くの記事の本文が変わるので、`⚠ health warning:` の「構造変質の疑い」（更新された文書が 50% を超える）が 1 回出る |
| h3 の無いページ | — | 節の分け方は変わらない。各節に `level: 2` が付く |

### Added

- **`taxAnswer.sections[].level`**（#147、SPEC-NTA-GET-TAX-ANSWER-008・019）: 節の見出しの段。ページの h2 の節は `2`、h3 の節は `3`。節は入れ子にせず、ページの順に 1 つの配列に並ぶ。h3 の節の親は、その前にある最も近い `level: 2` の節。0.25.0 以前に DB に入れた行は、DB から返すときに `level: 2` を補う

### Fixed

- **`nta_get_tax_answer` の `sections` が、ページの小見出し h3 を落としていた**（#147、SPEC-NTA-GET-TAX-ANSWER-019・007・008）: 節を切る見出しが h2 だけだったため、h3 の見出しの文字列は応答にも DB の本文にも入らず、h3 の下の段落は上の h2 の節に続けて入っていた。2026-09-15 に国税庁が No.6101 の 4 つの見出しを h2 から h3 に変えたことで `sections` が 7 つから 3 つに減って見つかったが、標本では 9 割近い記事が以前から h3 を持っていた。h2 と h3 のどちらでも節を切り、h2 の次の見出しが h3 のときはその h2 の節を `paragraphs: []` で作り、「サイトマップ」「お問い合わせ先」で始まる見出しの除外を h3 にも効かせた。markdown では h3 の節を `### ` で書く。国税庁サイトの経路・書き戻した行・`--bulk-download-tax-answer` で入れた行で同じ分け方になる。DB の本文（`full_text`）にも h3 の見出しが `【<見出し>】` として入るので、入れ直した行は h3 の見出しの語で検索に当たるようになる。h4 以下の見出しは今のまま読まない

### Docs

- 仕様 SPEC-NTA-GET-TAX-ANSWER-018 の例の「同じ DB でもう一度呼ぶと」に、記事が DB に無いという前提を書き足した（#146、仕様 PR #148。実装とテストは変えていない）
- README に「タックスアンサーの小見出し」の節と入れ直しの案内、llms.txt の `nta_get_tax_answer` の行に節の分け方を書いた

### Tests

- 仕様の差分 `20261005-tax-answer-h3-sections` の受入テスト（`src/tools/spec-20261005-tax-answer-h3-sections.test.ts`、16 件）を足した。ADDED 1（019）・MODIFIED 2（007・008）の ID を確かめる。fixture として 2026-10-05 JST に保存した No.6101（h3 あり）と No.1222（h2 の直後に h3）を足した。既存のテストは変えていない

## [0.25.0] - 2026-10-05

**minor リリース** — ローカル DB の場所を、応答・案内のコマンド・起動時のログ・新しい `--status` で確かめられるようにした（#138、houki-hub `docs/DECISIONS.md` 2026-10-04 の T6）。あわせて、保存したタックスアンサーの索引を読めない・保存できないことをログに出す（#137）。仕様 PR は #142（差分 `20261004-db-location`）。DB のスキーマの版は 12 のまま。

> 検索 6 ツールの `freshness` の形、「DB に 1 件も無い」ときの `hint` の文、案内のコマンドの形が変わる。`hint` の先頭の文で場面を見分けているスクリプトは直す必要がある（下の「互換性」）。

既定の DB のファイル名（`cache.db`）に DB の版は入れない（T6 の (f)）。これは houki-hub の DECISIONS.md の決定で、houki-nta-mcp では Issue を立てていない。

閉じる Issue: #138 #137

### 互換性

| 場面 | 0.24.x | 0.25.0 |
| --- | --- | --- |
| 検索 6 ツールの成功の応答の `freshness` | `db_path` が無い | `freshness.db_path` に引いた DB のパス（ホームは `~`） |
| 範囲に文書が無いときの `freshness` | キーが無い | 取得日時の 4 つが `null`、`db_path` は DB のパス |
| `freshness.warning` のコマンド | `` `--bulk-download-qa` ``（フラグだけ） | `` `npx -y @shuji-bonji/houki-nta-mcp@latest --bulk-download-qa` ``（環境変数で起動したときは前に変数が付く） |
| 「DB に 1 件も無い」ときの `hint` の先頭 | どの場面でも `MCP サーバーが開いている DB（<絶対パス>）に…が入っていません`（`nta_search_tsutatsu` は `初回は …` でパスなし） | `ローカル DB（<パス>）がありません` / `HOUKI_NTA_DB_PATH が指すファイル（<パス>）がありません` / `ローカル DB（<パス>）にはまだ何も投入されていません` / `ローカル DB（<パス>）に…が入っていません`。`hint` の先頭で場面を見分けているスクリプトは直す必要がある |
| 版の合わない DB の `hint` の先頭 | `MCP サーバーが開いている DB（<絶対パス>）の版 …` | `ローカル DB（<パス>）の版 …` |
| `nta_inspect_pdf_meta` で DB が無いときの `hint` | `` `--bulk-download-<docType>` で投入済みか確認してください。… `` | DB の状態の文（パスと投入のコマンド）。`qa-jirei` のフラグは `--bulk-download-qa` |
| 案内のコマンド（`next_actions[].example.command`、`hint`、CLI のエラーの文） | `houki-nta-mcp --<フラグ>` | `npx -y @shuji-bonji/houki-nta-mcp@latest --<フラグ>`。`HOUKI_NTA_DB_PATH` / `XDG_CACHE_HOME` で起動したときは `HOUKI_NTA_DB_PATH="$HOME/…" npx -y …` のように前に、CLI に `--db-path` を付けたときは後ろに `--db-path=…` が付く |
| MCP サーバーの起動時のログ（標準エラー出力） | `started` の JSON の 1 行 | 次の行に `msg` が `DB: <絶対パス>（DB の場所の設定: <名前>）` の JSON |
| CLI `--status` | 無い（`ERROR: 未知のフラグ: --status` で終了コード 2） | DB の場所・設定・件数を出す。DB を作らず移行もしない |
| `nta_get_tax_answer` で保存した索引を読めない・保存できない | 何も出ない | MCP サーバーのログに `warn` の行。応答は変わらない |

### Added

- **CLI `--status`**（#138、SPEC-NTA-CLI-STATUS-001〜008）: 1〜3 行目に版・DB の場所・DB の場所を決めた設定（`--db-path` / `HOUKI_NTA_DB_PATH` / `XDG_CACHE_HOME` / `既定`）を出す。同じフォルダーにほかの `cache*.db` があれば `[WARN]` の行（ファイルは開かず、名前・大きさ・最終更新だけ）。版 12 の DB では `schema_version` と、基本通達と 5 種別ごとの件数・国税庁の索引から消えた件数・取得日時の範囲を出す。DB が無い・版の記録が無い・版 3〜11 は終了コード 0、版 1・2・新しい・読めない・開けないは 1。DB は読み取り専用で開き、作らず、版 3〜11 も移行しない（houki-hub DECISIONS.md 2026-10-05）。一緒に使えるのは `--db-path` だけ（SPEC-NTA-CLI-ENTRY-002・004・007）
- **MCP サーバーの起動時のログに DB の場所**（#138、SPEC-NTA-CLI-ENTRY-009）: `started` の行の次に、`msg` が `DB: <絶対パス>（DB の場所の設定: <名前>）`、`meta` が `{ db_path, setting }` の JSON の行を出す。この行のために DB は開かない
- **検索 6 ツールの `freshness.db_path`**（#138、SPEC-NTA-SEARCH-RULES-022）: エラーでない応答には `freshness` を常に置き、`db_path` に引いた DB のパス（ホームディレクトリの部分は `~`。SPEC-NTA-DB-SCHEMA-028）を入れる

### Changed

- **「DB に 1 件も無い」ときの `hint` を DB の状態ごとに分けた**（#138、SPEC-NTA-DB-SCHEMA-029・021）: ファイルが無い・`HOUKI_NTA_DB_PATH` が指すファイルが無い・版の記録が無い・その種別が無い、の 4 つ。どれも開こうとした DB のパスを含む。その種別が無いときは、投入したシェルで `--status` を実行して DB が同じか確かめる手順を書く。版の合わない DB の文の先頭も `ローカル DB（<パス>）` にした。`code`・`error`・`next_actions` の `action` は変えていない
- **案内のコマンドを `npx -y @shuji-bonji/houki-nta-mcp@latest <フラグ>` にした**（#138、SPEC-NTA-DB-SCHEMA-026・027）: `next_actions` の `cli_bulk_download`、各ツールの `hint`、`freshness.warning`、取得時点を読めないときの案内（SPEC-NTA-COMMON-ERRORS-017）、CLI のエラーの文（SPEC-NTA-DB-SCHEMA-021）。DB の場所を環境変数で決めたときは同じ変数を前に、CLI の `--db-path` は後ろに、シェルでそのまま動く形で付ける。`--help` の使い方と `--quickstart` の後の「次に試すこと」、フラグだけを書いた文は変えていない
- **範囲に文書が無いときも `freshness` を付ける**（SPEC-NTA-SEARCH-RULES-017・022）: 取得日時の 4 つを `null` にする。0.24.1 では `freshness` のキーが無かった
- **同じ処理を選ぶフラグを 2 回渡したとき（`--status --status`）の 2 回目も「余分な引数」にした**（SPEC-NTA-CLI-ENTRY-007 の表の 1 行目）: 0.24.x は文字列で比べていたので、同じフラグの 2 回目を受け付けていた

### Fixed

- **保存したタックスアンサーの索引を読めない・保存できないことが、どこにも出なかった**（#137、SPEC-NTA-GET-TAX-ANSWER-018、SPEC-NTA-DB-SCHEMA-025）: 「まだ保存していない」とみなすのを `tax_answer_index_page` に索引の URL の行が無いときだけにし、表の列が足りないなどで SQL が失敗したときは、記事を返したうえで MCP サーバーのログに `warn`（`scope` は `nta_get_tax_answer`、`meta` は `table`・`db_path`・`error`）を出す。保存の失敗と、304 のときの取得日時の書き換えの失敗も同じ形で出す。応答は変えていない。`--bulk-download-tax-answer` の書き込みの失敗の扱いは変えていない
- **`nta_inspect_pdf_meta` の `qa-jirei` の `hint` が、無いフラグ `--bulk-download-qa-jirei` を書いていた**（SPEC-NTA-INSPECT-PDF-META-001）: `--bulk-download-qa` に直した

### Docs

- README に「`hint` の先頭ごとの DB の状態」の表、MCP サーバーが開いた DB を確かめる 3 つの手段、`--status`、案内のコマンドの形を書いた。CONTRIBUTING.md に「ローカル DB を使う開発」の節を足した。docs/DATABASE.md の DB の場所に `--db-path` と設定の名前を書いた

### Tests

- 仕様の差分 `20261004-db-location` の受入テスト（`src/tools/spec-20261004-db-location.test.ts`・`src/spec-20261004-db-location.test.ts`）を足した。ADDED 15・MODIFIED 23 の ID を確かめる。MODIFIED の ID で期待値の変わる既存のテスト 8 ファイルを直した

## [0.24.1] - 2026-10-04

**patch リリース** — 検索ツールの `freshness` の範囲から、国税庁の索引から消えた文書を外した（#139）。応答のフィールドは変えず、`freshness` の値の計算だけが変わる。DB のスキーマは変えていない（版 12 のまま）。仕様 PR は #140（SPEC-NTA-SEARCH-RULES-017 の MODIFIED）。

0.24.1 から、検索ツールの `freshness` は国税庁の索引にある文書だけで判定します。索引から消えた文書（`index_status: "removed_from_index"`）は取り直されないため、0.24.0 までは、その古い取得日時のせいで投入をやり直しても `stale` や `outdated` のままになることがありました。DB を作り直す必要はありません。

閉じる Issue: #139

### Fixed

- **文書系 5 ツールの `freshness` が、国税庁の索引から消えた文書の古い取得日時で止まっていた**（#139、SPEC-NTA-SEARCH-RULES-017）: `nta_search_qa`・`nta_search_tax_answer`・`nta_search_kaisei_tsutatsu`・`nta_search_jimu_unei`・`nta_search_bunshokaitou` の `freshness` は、その種別（税目で絞ったときはその税目）の文書すべての取得日時の範囲から決めていた。bulk download は索引から消えた文書の行を消さずに `orphaned_at` を付けて残し、取り直さないので、その行の古い取得日時が `oldest_fetched_at` になり、投入をやり直しても `fresh` に戻らなかった。30 日を過ぎると `outdated` になり、`warning` が案内するフラグを実行しても直らなかった（2026-10-04 JST の DB ではタックスアンサー No.2882 の 1 行が原因で、`--bulk-download-everything` の直後の `nta_search_tax_answer` が `stale` だった）。範囲を `orphaned_at` の無い行だけにした。範囲に索引にある文書が 1 件も無いときは `freshness` を付けない。0 件の応答の `freshness` も同じ範囲で決める。検索結果・`index_status`・`orphaned_at`・`search_notes`・0 件の `hint` の件数・`DOC_NOT_FOUND` の判定は変えない。`nta_search_tsutatsu`（通達の節）は索引から消えた印を持たないので変わらない

### 互換性

| 場面 | 0.24.0 | 0.24.1 |
| --- | --- | --- |
| 範囲に索引から消えた文書があり、その取得日時が範囲の中で最も古い | その日時が `oldest_fetched_at` になり、`staleness` が投入をやり直しても `fresh` に戻らない。30 日を過ぎると `outdated` と `warning` | 索引にある文書の最も古い取得日時が `oldest_fetched_at` になる。投入をやり直せば `fresh` に戻る |
| 範囲に索引から消えた文書があり、その取得日時が範囲の中で最も新しい | その日時が `newest_fetched_at` | 索引にある文書の最も新しい取得日時が `newest_fetched_at`（実際には起きにくい。消えた文書は取り直されないため） |
| 範囲の文書がすべて索引から消えている | `freshness` が付く | `freshness` が付かない |
| 索引から消えた文書が無い | — | 変わらない |
| `nta_search_tsutatsu` | — | 変わらない |

### Tests

- 仕様の差分 `20261004-freshness-orphaned` の受入テスト（`src/tools/spec-20261004-freshness-orphaned.test.ts`、35 件）を足した。017 の例 2・3・4 を 5 種別で、範囲がすべて印付きの DB、`nta_search_tsutatsu` が変わらないことを確かめる

## [0.24.0] - 2026-10-04

**minor リリース** — 段階 5（houki-hub `docs/notes/2026-09-29-plan-spec-issues.md`）。検索の規則（#81・#80・#72）、国税庁サイトから取る経路（#120・#128・#131）、ローカル DB と CLI（#106・#107・#109・#110・#111・#112）を、承認済みの仕様の差分どおりに直した。仕様 PR は #132（specs/current の直し漏れ、#123）・#133（検索の規則）・#134（国税庁サイトから取る経路）・#135（DB と CLI）。

> **DB のスキーマの版を 12 に上げた。** v0.3.0〜v0.23.x で作った DB（版 3〜11）は、0.24.0 の CLI かツールが最初に開いたときに、行を保ったまま版 12 に移行する。**取り込み直しは要らない。**
>
> **0.24.0 に上げた後は、同じ DB を 0.23.x 以前の CLI や MCP サーバーで開かないこと。** 0.23.x は版が新しい DB を全テーブルを消して作り直す（0.23.x の動きで、0.24.0 では直せない）。MCP クライアントの設定やプラグインの版を 0.23.x 以前に戻すときは、`HOUKI_NTA_DB_PATH` で別の DB ファイルを指すこと。

閉じる Issue: #123 #80 #81 #72 #120 #128 #131 #106 #107 #109 #110 #111 #112

### 互換性

T2 の互換の扱い（旧 code → 新 code を書き、同じ日に houki-research-skill の `docs/ERROR-CODES.md` を直し、minor を上げる。旧 code を並行して返す期間は設けない）に従う。

#### エラーの code の置き換え（#120、SPEC-NTA-COMMON-ERRORS-018・019）

`nta_get_qa`・`nta_get_tax_answer`・`nta_get_tsutatsu` が国税庁サイトから取れなかったときの code を、houki-egov-mcp と同じ 4 つに分けた。houki-research-skill の `docs/ERROR-CODES.md` を同じ日に直す。

| 場面 | 0.23.0 | 0.24.0 |
| --- | --- | --- |
| 国税庁サイトが 429 | `SOURCE_API_ERROR`・`retryable: true` | `SOURCE_RATE_LIMITED`・`retryable: true`（取り直さない） |
| 国税庁サイトが 30 秒以内に応答しない | `SOURCE_API_ERROR`・`retryable: true` | `SOURCE_TIMEOUT`・`retryable: true` |
| 国税庁サイトに接続できない（`ENOTFOUND` など） | `SOURCE_API_ERROR`・`retryable: true`・`detail.status` 無し | `SOURCE_UNAVAILABLE`・`retryable: true`・`detail.cause` |
| 国税庁サイトが 403・400 など | `SOURCE_API_ERROR`・`retryable: true`・`retry_later` | `SOURCE_API_ERROR`・`retryable: false`・`next_actions` 無し |
| `nta_get_tsutatsu` の目次のページが 404 | `SOURCE_API_ERROR`・`retryable: true` | `SOURCE_API_ERROR`・`retryable: false` |
| `nta_get_tsutatsu` の `SOURCE_*` | `tool` が無い | `tool: "nta_get_tsutatsu"` を付ける |

#### 引数・応答（#72・#81・#80・#128・#131）

| 場面 | 0.23.0 | 0.24.0 |
| --- | --- | --- |
| `nta_search_qa` に `domain` を渡す | 成功（`tax` は省いたときと同じ結果、それ以外は `results: []`） | `INVALID_ARGUMENT`（`detail.issues[0].path: "domain"`）。`domain` を外して呼び直す。税目は `topic` で絞る |
| `search_notes`・`scoreReasons` の英字の語 | 小文字 | 渡した表記（大文字と小文字は渡したまま） |
| `"QR コード"` のように 2 文字の英字の語と 3 文字以上の語が混ざり、本文の英字が大文字 | `results: []` | 本文に `QR` を含む文書を返す |
| `keyword` が 2 文字の略称（`消法` など） | 正式名を含む文書だけ | 略称を含む文書も返す。`search_notes` は略称と正式名の探し方を書く文 |
| `keyword` が 1 文字の略称で正式名が 2 文字（`民`・`商`・`刑`） | 常に 0 件 | 正式名を部分一致で探す |
| `nta_get_tax_answer` に `8xxx`・`0xxx` | `INVALID_ARGUMENT`（先頭の桁が未対応） | `8xxx` は記事を返す。`0xxx` は `DOC_NOT_FOUND` |
| `nta_get_tax_answer` で DB に無く、国税庁の索引に無い番号 | 先頭の桁のフォルダを取りに行き、転送なら `DOC_NOT_FOUND` | 記事を取りに行かずに `DOC_NOT_FOUND`（`detail.url` は索引の URL、`detail.status` 無し） |
| `nta_get_tax_answer` で DB に無い `2010`・`4402`・`7400` など 113 件 | `DOC_NOT_FOUND` | 記事を返す |
| `--tax-answer-taxonomy=saigai` など 5 個（`zoyo`・`hyoka`・`hotei`・`fufuku`・`saigai`） | 使えない値 | 使える |
| `nta_search_jimu_unei`・`nta_inspect_pdf_meta`（`jimu-unei`）の `legal_status.note` | `通達は行政内部文書。…` | `通達・事務運営指針は行政内部文書であり、…`（`nta_get_jimu_unei` の json と同じ） |

#### DB と CLI（#106・#107・#109・#110・#111・#112）

| 場面 | 0.23.x | 0.24.0 |
| --- | --- | --- |
| 版 3〜11 の DB を開く | 版 11 に移行（3〜10）・そのまま（11） | 行を保ったまま版 12 に移行 |
| 版 12 以上・版を読めない DB を開く | 全テーブルを消して作り直す（12 以上）・例外（読めない） | どの入口も変えない。CLI は終了コード 1、読むだけのツールは `hint` で案内、書き戻すツールは国税庁サイトから取って返す |
| 版 1・2 の DB を開く | どの入口でも全テーブルを消して作り直す | 投入のフラグだけが作り直す。ほかの CLI は終了コード 1、ツールは使わない |
| DB の無い場所で検索ツール・`--refresh-stale=<日数>` | フォルダーと空の DB を作る | 作らない |
| DB の無い場所で `--refresh-stale=<日数> --apply` | 空の DB を作り、何も取り直さない | 作らない。`[ERROR] DB がまだありません …`、終了コード 1 |
| `document` に 5 つ以外の `doc_type` を書く | 入る | `CHECK constraint failed` |
| `--version` | `0.23.0` | `@shuji-bonji/houki-nta-mcp v0.24.0` |
| 知らないフラグ・フラグでない引数・`=` の無いフラグ・数でない日数 | 読み飛ばし、ほかに処理が無ければ MCP サーバーとして起動 | `ERROR: …`、終了コード 2 |
| 処理を選ぶフラグが 2 つ以上 | 決まった順で最初の 1 つだけ実行 | `ERROR: 余分な引数: …`、終了コード 2 |
| 処理が使わないフラグ（`--bulk-download-all --tsutatsu=…` など） | 黙って使わない | `ERROR: 余分な引数: …`、終了コード 2 |
| `--db-path=<path>` だけ | MCP サーバーとして起動（そのパスは使わない） | `ERROR: 処理を選ぶフラグがありません …`、終了コード 2 |
| 税目フラグに一覧に無い値 | 終了コード 1 | 終了コード 2（文は同じ） |
| `--tsutatsu` に 4 種以外 | DB を開いた後に `fatal error`、終了コード 1 | 使える値を出して終了コード 2。DB は開かない |
| `--help` と値の誤った税目フラグ | 使い方を出して終了コード 0 | 値のエラーで終了コード 2 |
| `--refresh-stale=<日数> --apply --refresh` | 差分更新（`--refresh` が効かない） | 条件付き取得を使わずに取り直す |
| `--refresh-stale=<日数> --refresh`（`--apply` なし） | 列挙だけ（`--refresh` は無視） | `ERROR: 余分な引数: --refresh`、終了コード 2 |
| 税目を絞った投入の `orphaned_at` | 付け直さない | 絞った税目の行に限って付け直す |
| `--check-baseline-drift` の対象外 4 件 | `status: "ok"`、`<ok>/9 OK` | `status: "not-applicable"`、`<ok>/5 OK, drift=<n>, 対象外=4` |

### Added

- **タックスアンサーの索引**（#128、SPEC-NTA-GET-TAX-ANSWER-003・016・017、SPEC-NTA-DB-SCHEMA-025）: `nta_get_tax_answer` は DB に無い記事の URL を国税庁の索引（`/taxes/shiraberu/taxanswer/code/`）で決める。索引は `tax_answer_index`・`tax_answer_index_page` に保存して使い回し、番号が見つからないときだけ前回の `Last-Modified` / `ETag` を付けて取り直す。`--bulk-download-tax-answer` も、税目で絞る前の索引のすべての記事を保存する（SPEC-NTA-CLI-BULK-DOWNLOAD-013）
- **DB の状態と入口ごとの扱い**（#107、SPEC-NTA-DB-SCHEMA-021）: DB を作るのは投入のフラグと、国税庁サイトから取れたときの書き戻すツール（`nta_get_tsutatsu`・`nta_get_qa`・`nta_get_tax_answer`）だけ。読むだけのツールと `--refresh-stale` は作らない
- **CLI の引数の検査**（#106、SPEC-NTA-CLI-ENTRY-006〜008、SPEC-NTA-CLI-BULK-DOWNLOAD-011）: 形 → 値 → 組み合わせの順に確かめ、誤りはどれも終了コード 2。引数の誤りは 2、処理の失敗は 1（houki-egov-mcp 0.19.0 と同じ分け方）
- **`--refresh-stale=<日数> --apply --refresh`**（#109、SPEC-NTA-CLI-REFRESH-007）
- **税目を絞った投入での索引から消えた文書の印**（#110、SPEC-NTA-CLI-BULK-DOWNLOAD-012）
- **`--check-baseline-drift` の `not-applicable`**（#111、SPEC-NTA-CLI-HEALTH-CHECK-001・003・007）

### Changed

- **検索で英字の大文字と小文字を区別しない**（#81、SPEC-NTA-SEARCH-RULES-021・003・004・006）
- **3 文字未満の略称は、元の語と正式名をそれぞれの長さで探して合わせる**（#80、SPEC-NTA-SEARCH-RULES-009・006）
- **`nta_search_qa` の `domain` を外した**（#72、SPEC-NTA-SEARCH-QA-010。SPEC-NTA-SEARCH-QA-002・003 は REMOVED）
- **`nta_get_tax_answer` の先頭の桁の検査を外した**（#128、SPEC-NTA-GET-TAX-ANSWER-002 は REMOVED、012 の例を直した）。書き戻す行の `taxonomy` は取得した URL の税目フォルダ（006・011）
- **事務運営指針の `legal_status.note` を 3 つのツールで揃えた**（#131、SPEC-NTA-SEARCH-JIMU-UNEI-002、SPEC-NTA-INSPECT-PDF-META-016、SPEC-NTA-GET-JIMU-UNEI-005。markdown の注は変えていない）
- **DB のスキーマの版 12**（#112・#128、SPEC-NTA-DB-SCHEMA-022・023・024）: `document.doc_type` を 5 つの値に限る CHECK を付けた（`document` を作り直し、`id` を含む列をそのまま写す）。`taxonomy` は制限しない
- **`--version` の文**（SPEC-NTA-CLI-ENTRY-003）: `<パッケージ名> v<版>`

### Removed

- 全データを消す関数 `clearAllData` と、`HOUKI_NTA_REFRESH=1` の説明（実装は無かった）。DB の中身を消したいときは DB のファイルを消す（#107）

### Documentation

- README: `nta_search_qa` の税目の絞り込み、国税庁サイトとの通信の失敗の表、DB の版（v0.24.0）、`--check-baseline-drift` の判定の対象、税目フラグの表（`--tax-answer-taxonomy` の 13 個・終了コード 2）
- tools/list の `nta_get_tax_answer` の説明と `no` の説明、`--help`（書き戻す 3 ツール、`--apply --refresh`、`--tsutatsu` の 4 つの正式名、終了コード）、`docs/DATABASE.md`（版の履歴と版の扱い、`tax_answer_index`）、`docs/DESIGN.md`、`llms.txt`

### Tests

- 仕様の差分 3 本の受入テストを足した（`src/tools/spec-20261003-search-rules.test.ts`・`-source-paths.test.ts`・`-db-cli.test.ts`、`src/spec-20261003-db-cli.test.ts`）。タックスアンサーの索引は 2026-10-03 JST の実測値から組み立てる（`tests/support/tax-answer-index.ts`）
- 承認済みの差分で期待値が変わる既存のテストは、その差分の仕様 ID を名前に入れて書き換えた（CLI の終了コード 1 → 2、`--help` と値の誤り、日数の誤り、`schema_version` 11 → 12、`not-applicable`、429 の code、タックスアンサーの番号と索引）
- REMOVED の仕様 ID（SPEC-NTA-SEARCH-QA-002・003、SPEC-NTA-GET-TAX-ANSWER-002）のテストを消した

### Specs

- 差分 `20261003-search-rules`・`20261003-source-paths`・`20261003-db-cli` を `specs/current/` に取り込み、`20261003-specs-current-catchup`（`specs/current/` へは仕様 PR #132 の中で反映済み）とあわせて 4 つを `specs/releases/v0.24.0/` へ移した

## [0.23.0] - 2026-10-03

**minor リリース** — 段階 4 の後半（houki-hub `docs/notes/2026-09-29-plan-spec-issues.md`）。応答の形（T4）と、hint・next_actions・説明文・CLI の使い方と実際の動きの食い違い（T5）を、承認済みの仕様の差分どおりに直した。仕様 PR は #125（T4）・#126（T5）。対象 Issue: #70 #71 #82 #108。エラーの `code` は変えていない。消したフィールド・名前を付け替えたフィールドは無い。DB のスキーマは変えていない（版 11 のまま）。

### 互換性

値の無いフィールドが「キーが無い」から `null` に変わる。`INTERNAL_ERROR` の `retryable` が `false` に変わる。

- **T4: 今まで「キーが無い」だった場面で `null` になるフィールド**（#71・#82）
  - 文書系の検索 5 ツールの `results[].issuedAt`（質疑応答事例・タックスアンサーは常に `null`。SPEC-NTA-SEARCH-RULES-015）
  - 検索の `results[].index_status`・`results[].orphaned_at`（索引にある文書。SPEC-NTA-SEARCH-RULES-011）
  - 取得 3 ツールの json の `document.issuedAt`・`document.issuer`・`document.orphanedAt`（SPEC-NTA-GET-KAISEI-TSUTATSU-004・006、SPEC-NTA-GET-JIMU-UNEI-004・005、SPEC-NTA-GET-BUNSHOKAITOU-004・006）。DB に税目が無い行では `document.taxonomy` も `null`（同じ 3 つの json の表の「値の無いフィールドは `null`」）
  - `nta_get_qa` の json の `qa.notice`・`qa.basisDate`（SPEC-NTA-GET-QA-008）
  - `nta_get_tax_answer` の json の `taxAnswer.effectiveDate`・`taxAnswer.taxCategory`（SPEC-NTA-GET-TAX-ANSWER-008）
  - 取得 5 ツールの json の `index_status`・`orphaned_at`・`notice`（索引にある文書と、国税庁サイトから取った事例・記事。各 004、SPEC-NTA-GET-QA-010、SPEC-NTA-GET-TAX-ANSWER-009）
  - キーの有無で「索引から消えたか」を見ていた利用側は、値（`index_status === "removed_from_index"`）で見るように直す必要がある
- **T4: 足したフィールド**
  - 検索の `results[].basisDate`（タックスアンサーは記事の「法令時点」から読んだ日付、ほかの種別は常に `null`。SPEC-NTA-SEARCH-RULES-015）
  - `nta_get_tax_answer` の json の `taxAnswer.basisDate`（`effectiveDate` から読んだ `YYYY-MM-DD`。検索の `basisDate` と同じ値。SPEC-NTA-GET-TAX-ANSWER-008）
  - `nta_search_tsutatsu` の 0 件の応答の `count: 0`・`freshness`・`legal_status`（SPEC-NTA-SEARCH-TSUTATSU-005・010）。`base_laws_by_tsutatsu` と `next_actions` は 0 件では付けない
  - `nta_inspect_pdf_meta` の索引の印（`index_status`・`orphaned_at`・`notice`。索引にある文書では `null`。SPEC-NTA-INSPECT-PDF-META-002）と、`save: true` で保存する PDF が 0 件のときの `saved: []`（SPEC-NTA-INSPECT-PDF-META-010）。`save` を渡さないときは今までどおり `saved` を付けない
  - `nta_get_kaisei_tsutatsu`・`nta_get_jimu_unei`・`nta_get_bunshokaitou` の markdown の `- **取得元**: ローカル DB（bulk download で取り込んだもの）` の行（`- **取得**` の行の次。各 005・006）。改正通達・文書回答事例の索引の状態の行は、この行の次に移った（各 004）
- **T4: `nta_get_tsutatsu` の国税庁サイトの経路の `available_clauses` が最大 50 件になる**（DB の経路と同じ。SPEC-NTA-GET-TSUTATSU-010）
- **T5: `INTERNAL_ERROR` と `UNKNOWN_TOOL`**（houki-egov-mcp と同じ形に揃えた）
  - 処理中の想定外の例外の `INTERNAL_ERROR` が `retryable: true` から `false` になり、`next_actions`（`retry_later`）が無くなる（SPEC-NTA-COMMON-ERRORS-006）
  - 国税庁のページの解析の失敗の `INTERNAL_ERROR`（`nta_get_tsutatsu` / `nta_get_qa` / `nta_get_tax_answer`）に `retryable: false` が付く（SPEC-NTA-COMMON-ERRORS-009）
  - `UNKNOWN_TOOL` の `error` が英語の `Unknown tool: <name>` から `存在しないツールです: <name>` になり、`retryable: false` が付く（SPEC-NTA-COMMON-ERRORS-002）
  - DB の取得時点を読めないときの `INTERNAL_ERROR`（SPEC-NTA-COMMON-ERRORS-017）は変えていない
- **T5: `next_actions` と案内**（#70）
  - `resolve_abbreviation` で houki-egov の管轄のエントリに `next_actions: [delegate_to_mcp]` を足した。houki-hub family にまだ無い管轄では、`hint` を「対応する MCP サーバーはまだありません」にし、`next_actions` を付けない（SPEC-NTA-RESOLVE-ABBREVIATION-003。houki-abbreviations 0.7.0 の辞書にはこの管轄のエントリは無い）
  - `nta_search_tax_answer` がヒットしたとき、先頭の記事を `nta_get_tax_answer` で読む `next_actions` を足した（SPEC-NTA-SEARCH-TAX-ANSWER-006）
  - `nta_search_tsutatsu` で DB が空のときの `hint` と `next_actions` の案内が `--bulk-download` から `--bulk-download-all` になる（SPEC-NTA-SEARCH-TSUTATSU-003）。1 つの通達だけを先に入れる `--bulk-download --tsutatsu=<正式名>` も `hint` に書いた

### Changed

- **`meta` は足していない**（T4 の「人が判断すること」1）。houki-nta-mcp のツールは時点の引数を持たず、取得の時点は検索の `freshness`、取得の `fetchedAt` と markdown の `取得:` の行で返している
- **`nta_search_tsutatsu` の `hits`・`message` と文書系 5 ツールの `results`・`hint` の名前は変えていない**（SPEC-NTA-SEARCH-RULES-020）

### Documentation

- tools/list の description: `resolve_abbreviation` の `abbr` の例を `"消基通", "所基通", "法基通"` にした（`電帳法` は houki-egov の管轄。#70）
- `nta_get_jimu_unei` の json の `legal_status.note` を、markdown の注と同じく「通達・事務運営指針は行政内部文書であり、…」で始めた（#70。拘束力の値は変えていない）
- `nta_get_tsutatsu` の `TSUTATSU_NOT_FOUND`（SPEC-NTA-GET-TSUTATSU-007）の `hint` から、版の段階名（「Phase 2d 以降は…」）を消した
- `houki-nta-mcp --help`: `--refresh` の説明を実際に消す範囲の文に直し、「環境変数」に `HOUKI_NTA_BASELINE_DIR`・`HOUKI_NTA_FILES_DIR` を足し、`--refresh-stale` の 2 行と標準エラー出力を「N 日より古い」に直した（#108。境界は今の `<` のまま）
- README のエラーの表の `UNKNOWN_TOOL`・`INTERNAL_ERROR` の行を `retryable: false` にし、`--refresh-stale` の例のコメントを「より古い」に直した

### Tests

- 仕様の差分 2 本の受入テストを足した（`src/tools/spec-20261003-t4-response-shape.test.ts`・`-t5-docs-mismatch.test.ts`）
- 承認済みの差分で期待値が変わる既存のテストは、その差分の仕様 ID を名前に入れて書き換えた（索引にある文書の印のキーが `null`、`nta_search_tsutatsu` の 0 件の `legal_status`、`UNKNOWN_TOOL` と `INTERNAL_ERROR` の `retryable` など）

### Specs

- 差分 `20261003-t4-response-shape`・`20261003-t5-docs-mismatch` を `specs/current/` に取り込み、`specs/releases/v0.23.0/` へ移した

## [0.22.0] - 2026-10-01

**minor リリース** — 段階 4（houki-hub `docs/notes/2026-09-29-plan-spec-issues.md`）。引数の検査（T1）、「見つからない」と「取得元の失敗」の code の分け方（T2）、全角・半角・ダッシュ類の揃え方（T3）を、承認済みの仕様の差分どおりに実装した。仕様 PR は #117（T1）・#121（T1 の docId の形の訂正）・#118（T2）・#119（T3）。対象 Issue: #64 #65 #66 #67 #68 #69 #79。DB は起動時にスキーマの版 11 へ移行し、再ダウンロードは要らない。

### 互換性

応答の `code` と、受け付ける引数が変わる。旧 code を並行して返す期間は設けない。

- **T2: code の置き換え**（#64・#65）
  - `nta_get_jimu_unei` / `nta_get_kaisei_tsutatsu` で文書が DB に無いとき: `TSUTATSU_NOT_FOUND` → `DOC_NOT_FOUND`（SPEC-NTA-GET-JIMU-UNEI-001・002、SPEC-NTA-GET-KAISEI-TSUTATSU-001・002、SPEC-NTA-COMMON-ERRORS-016）。`error` の文・`hint`・`available_doc_ids`・`next_actions` は変えていない。`nta_search_tsutatsu` / `nta_get_tsutatsu` の `TSUTATSU_NOT_FOUND` はそのまま
  - `nta_get_qa` / `nta_get_tax_answer` で国税庁サイトにページが無いとき（HTTP 404・410、`/error/404.htm` への転送）: `SOURCE_API_ERROR`（`retryable: true`、`retry_later`）→ `DOC_NOT_FOUND`（`retryable: false`、`next_actions` は `nta_search_qa` / `nta_search_tax_answer`）（SPEC-NTA-GET-QA-014、SPEC-NTA-GET-TAX-ANSWER-013）
- **T1: 引数の検査**（#66 の形・#67・#68・#69・#79）
  - 検索 6 ツールの `limit` は 1 以上 50 以下の整数。0・51 以上・小数・数値でない値を丸めずに `INVALID_ARGUMENT` にする（#68、SPEC-NTA-COMMON-ERRORS-012、各検索ツールの ID）。v0.21.3 は 1 件・50 件に丸め、小数を切り捨てていた
  - 必須の文字列（検索 6 ツールの `keyword`、`abbr`、`name`、`docId`、`category`、`id`、`no`）の空文字と、空白だけの値を `INVALID_ARGUMENT` にする（#69、SPEC-NTA-COMMON-ERRORS-013・014）。v0.21.3 は空の `keyword` に `results: []` と「該当なし」、空の `abbr` に `resolved: null` を返していた
  - 識別子の形を、DB と国税庁サイトを引く前に確かめる（#66、SPEC-NTA-COMMON-ERRORS-015）。文書系 3 ツールの `docId` は使える文字と `/` の区切りだけを見る（SPEC-NTA-GET-KAISEI-TSUTATSU-010・SPEC-NTA-GET-JIMU-UNEI-010・SPEC-NTA-GET-BUNSHOKAITOU-010。2026-10-02 に DB の全件で確かめた形）。`nta_get_qa` の `category` / `id` は 1 桁か 2 桁の数字（SPEC-NTA-GET-QA-013）
  - `nta_get_tax_answer` の `no` は 4 桁の数字だけを受け付ける（SPEC-NTA-GET-TAX-ANSWER-012）。v0.21.3 は `"61"` や `"61011"` も先頭の桁で税目を決めて取りに行っていた
  - inputSchema の検査の `detail.issues` を違反 1 件ごとの要素に分け、`path` に引数名（必須の引数が無いときも）、`message` に決まった日本語の 1 文を入れる（#79、SPEC-NTA-COMMON-ERRORS-010・011）。`hint` の括弧の中は「型・必須・enum・範囲・形式・未知の引数」（SPEC-NTA-COMMON-ERRORS-007）。v0.21.3 は違反が 2 つ以上あると 1 要素にまとまり、`path` が空文字のことがあり、`message` は検査の部品の英文（`must be number` など）だった
  - `nta_search_tsutatsu` の空の `keyword` のエラーも `tool`・`detail.issues` を持つ形にした（SPEC-NTA-SEARCH-TSUTATSU-002）
- **T3: 全角の識別子と略称を半角に揃える**（#66 の全角）
  - `nta_get_qa` の `category` / `id`、`nta_get_tax_answer` の `no`、文書系 3 ツールと `nta_inspect_pdf_meta` の `docId` は、全角の数字・ダッシュ類を半角に揃えてから形を確かめ、DB と国税庁サイトを引く（SPEC-NTA-SEARCH-RULES-019、SPEC-NTA-GET-QA-016・SPEC-NTA-GET-TAX-ANSWER-015・各ツールの 011・SPEC-NTA-INSPECT-PDF-META-020）。`"６１０１"` は `"6101"` と同じ応答（v0.21.3 は `INVALID_ARGUMENT`）
  - `resolve_abbreviation` の `abbr`、`nta_get_tsutatsu` の `name`、検索キーワードの略称の展開は、全角英数字・ダッシュ類・全角スペースを半角に揃えてから辞書を引く（SPEC-NTA-RESOLVE-ABBREVIATION-008、SPEC-NTA-GET-TSUTATSU-018）。`ＰＬ法` は `PL法` と同じ結果。応答の `abbr` / `keyword` は渡した値のまま
  - **スキーマの版が 11 になる**（SPEC-NTA-DB-SCHEMA-001・019・020）。0.22.0 で開いた DB は 0.21.x では開けない（版が新しい DB を開くと、0.21.x は全テーブルを作り直す）
- **依存を `@shuji-bonji/houki-abbreviations` `^0.7.0` に上げた**。0.7.0 の `normalizeJpText` はダッシュ類（`‐` `‑` `–` `—` `―` `−`）も `-` にする（SPEC-NTA-SEARCH-RULES-007）。`computeDaysSince` は読めない取得時点に例外を投げる

### Changed

- **スキーマの版 11 への移行**（T3、SPEC-NTA-DB-SCHEMA-019・020）: 版 10 の DB を開くと、国税庁サイトを取りに行かずに `clause`（条番号・題名・本文・段落）、`section`（題名）、`document`（題名・本文）の文字列を 0.7.0 の正規化で入れ直す。手順は版 4 → 5 と同じで、`section.content_hash` は未計算に戻し、`document.content_hash` は入れ直した行だけ計算し直す。2026-10-01 に確かめた作者の DB では、ダッシュ類を含む行は `clause` 47 件・`document` 71 件だった
- **DB の取得時点を読めないとき**（T2、SPEC-NTA-COMMON-ERRORS-017）: 検索 6 ツールは、DB の `fetched_at` を日付・時刻として読めない（空文字、`2026/05/08` のような書き方、暦に無い日付）とき、想定外の例外ではなく `INTERNAL_ERROR`・`retryable: false` と、その種別の投入フラグで取り込みをやり直す案内を返す。取り込みが書く `fetched_at` ではこのエラーは起きない
- **`nta_get_qa` / `nta_get_tax_answer` の `SOURCE_API_ERROR` に `tool` を付けた**（SPEC-NTA-GET-QA-015、SPEC-NTA-GET-TAX-ANSWER-014）
- **引数の検査の実装を SDK の `fromJsonSchema` から `src/tools/tool-args.ts` の `checkArgs()` に置き換えた**（T1）
- **tools/list の description**: 文書系 3 ツールの `taxonomy` に「値は列挙で検査しない。DB に無い値のときは available_taxonomies で正しい値を返す」を足した（#67、SPEC-NTA-SEARCH-RULES-018。`nta_search_kaisei_tsutatsu` の 4 つの値は例として残した）。識別子と略称の description に形と全角の扱いを、`nta_get_qa` / `nta_get_tax_answer` にページが無いときの code を足した

### Documentation

- README に「引数の検査（v0.22.0）」の節を足し、エラー応答の例の code を `DOC_NOT_FOUND` に直した

### Tests

- 仕様の差分 3 本の受入テストを足した（`src/tools/spec-20261001-t1-argument-guards.test.ts`・`-t2-error-codes.test.ts`・`-t3-normalize.test.ts`）
- 承認済みの差分で期待値が変わる既存のテストは、その差分の仕様 ID を名前に入れて書き換えた。取得系のテストの docId（`'A'`・`'J'`・`'no-such-doc'` など）は、T1 の形（`税目/フォルダー名`）に書き換えた

### Specs

- 差分 `20261001-t1-argument-guards`・`20261001-t2-error-codes`・`20261001-t3-normalize`・`20261002-t1-docid-forms` を `specs/current/` に取り込み、`specs/releases/v0.22.0/` へ移した。取り込み済みだった `20260930-cli-db-undecided-to-issues`（#114）も同じ場所へ移した

## [0.21.3] - 2026-09-30

**patch リリース** — DB に入れる値と保存するファイル名の扱いの不具合 3 件を直した（#73）。応答が一見正しく見えるまま、DB の行か保存したファイルが求めたものと違う状態になっていた。DB のスキーマは変えていない（版 10 のまま）。

### Fixed

- **`nta_get_tax_answer` の記事番号をページの見出しから読んでいた**（#73、SPEC-NTA-GET-TAX-ANSWER-011、008 の本文も変更）: 見出しが `No.<番号> <題名>` の形でないページでは `taxAnswer.no` が空文字になり、国税庁サイトから取った記事を DB に書き戻す行の文書 ID も空文字、税目も無しになっていた。記事番号は引数の `no`（前後の空白を除いたもの）で決めるように変えた。DB から返すときも、行に記録された番号が空なら `no` で埋める。見出しが `No.<番号> <題名>` の形のページ（2026-09-30 に確かめた範囲では国税庁サイトのすべてのタックスアンサー）では応答は変わらない。0.21.2 以前に文書 ID が空の行（`doc_type = 'tax-answer'` で `doc_id = ''`）ができていた場合は、この版では消さない（今の国税庁サイトではできる条件が無く、消す移行でスキーマの版を上げると古い版で開いたときに全テーブルが作り直されるため）。あれば `sqlite3 <DB> "DELETE FROM document WHERE doc_type = 'tax-answer' AND doc_id = ''"` で消せる
- **`nta_get_kaisei_tsutatsu` が `kind` の無い添付 PDF に `kind` を補わなかった**（#73、SPEC-NTA-GET-KAISEI-TSUTATSU-008、005・006 の本文も変更）: v0.6.0 までに入れた行の添付 PDF は `kind` を持たず、json では `kind` が無いまま、markdown では「その他」の行になっていた。`nta_inspect_pdf_meta` と同じく題名から `kind` を決めて返す。「別紙 N」の付け替え（#44）は決めた `kind` に対して行う。DB は書き換えない。`nta_get_jimu_unei` と `nta_get_bunshokaitou` にも同じ補いを入れた（SPEC-NTA-GET-JIMU-UNEI-008・SPEC-NTA-GET-BUNSHOKAITOU-008。こちらは「別紙 N」の付け替えは行わない）
- **`nta_inspect_pdf_meta` の保存ファイル名を URL の最後のパス要素だけで決めていた**（#73、SPEC-NTA-INSPECT-PDF-META-018、010 の本文も変更）: 同じ文書の添付 PDF に最後のパス要素が同じで途中のディレクトリが違う URL（`…/0026003-067/pdf/01.pdf` と `…/0026003-068/pdf/01.pdf` など）があると、2 つ目を取得せずに 1 つ目のファイルを `cached: true` で返していた。ファイル名は `kind` で絞る前の添付 PDF 全体から決め、最後のパス要素が重なる PDF は重ならなくなるまで前のパス要素を `_` でつないで付ける（`0026003-067_pdf_01.pdf`）。重ならない PDF のファイル名と、既に保存したファイルはそのまま

### Changed

- **`@shuji-bonji/houki-abbreviations` の依存を `^0.4.1` から `^0.6.1` に上げた**: 0.x の `^` は minor を跨がないため、0.4.1 のまま取り込んでいた。このサーバーが使う関数（`resolveAbbreviation` / `normalizeJpText` / `normalizeSearchQuery` / `listBySourceMcpHint` / `judgeStaleness` / `STALENESS_THRESHOLDS`）の結果は 0.4.1 と 0.6.1 で同じで、実行されるコードは変えていない。houki-hub `docs/notes/2026-09-29-plan-spec-issues.md` の段階 0

### Tests

- 仕様の差分 `20260930-nta-73-db-values` の受入テスト（`src/tools/spec-20260930-nta-73-db-values.test.ts`）を足した。足した仕様 ID は 5 件

## [0.21.2] - 2026-09-29

**patch リリース** — 実行されるコードは変えていない。業務の名前（税法・税務・通達など）で探す人に見つかるよう、npm の説明と keywords、README の冒頭を直した。

### Changed

- **npm の `description`**（`package.json`）: 日本語の文を「税務の下調べで、国税庁の通達と事例を LLM から引くための MCP サーバー。」で始めた（合計 215 文字。npm の上限 255 文字以内）。英語の 1 文と `server.json` の `description` は変えていない
- **npm の `keywords`** と plugin の `keywords`: `japanese-law` `tax-law` `japanese-tax` `legal-research` と、日本語の `国税庁` `税法` `税務` `通達` `基本通達` `質疑応答事例` `タックスアンサー` `文書回答事例` を足した
- **README**: 冒頭に「できること」（6 種類の文書の件数と `legal_status` の表）、「相談の形の問いでの使い方」（タックスアンサー 1900・1906 と所得税法第 121 条第 1 項の例）、「まず試す」（設定と `--quickstart`）を置いた

## [0.21.1] - 2026-09-28

**patch リリース** — 検索ツールの `snippet`（本文の抜粋）が、4 文字以上の語の途中で `<b>` を閉じて切れることがあった不具合を直した（#97）。あわせて、初版の仕様の「未決」のうちテストが無いだけだった 65 件に受入テストと仕様 ID（34 件）を足し、7 本の仕様の差分を `specs/current/` に取り込んだ。検索の抜粋のほかに、応答の形は変わらない。

### Fixed

- **検索の `snippet` が語の途中で切れる**（#97、SPEC-NTA-SEARCH-RULES-015・SPEC-NTA-SEARCH-TSUTATSU-004）: 抜粋を FTS5 の `snippet()`（トークン 16 個）で作っていたため、trigram で 2 トークン以上にまたがる 4 文字以上の語が抜粋の端にかかると、`<b>源泉徴</b> … ` のように語の途中で切れていた。`highlight()` で合った箇所に印を付け、最初に合った箇所の前後 16 文字を JS で切り出すように変えた。合った箇所の途中では切らず、前後を切った側に ` … ` を付ける。2 文字の語を LIKE で探したときの抜粋も同じ切り出し方にした。抜粋の長さは、トークン 16 個分から前後 16 文字ずつに変わる。文書系検索 5 ツールと `nta_search_tsutatsu` の両方

### Tests

- 仕様の差分 7 本の受入テストを足した（`src/tools/spec-20260927-*.test.ts`）。仕様 PR は #84・#85・#86・#88・#89・#90・#91。テストは実装を変えずに通り、#85 の 1 件だけが上の不具合で落ちていた
- #97 の受入テスト（`src/tools/snippet-cut.test.ts`）を足した
- `src/tools/doc-search-zero-hit.test.ts` のテスト名 1 件を、呼んでいるツールの名前（`nta_search_tax_answer`）に直した

### Specs

- 7 本の差分（`20260927-index-status-marks`・`-argument-and-parse-errors`・`-search-hit-responses`・`-search-keyword-rules`・`-search-zero-hits`・`-get-responses`・`-fetch-paths`）を `specs/current/` に取り込み、`specs/releases/v0.21.1/` へ移した。足した仕様 ID は 34 件。取り込み済みだった `20260926-processing-flow`（#63）と `20260926-undecided-to-issues`（#74）も同じ場所へ移した

## [0.21.0] - 2026-09-26

**minor リリース** — `nta_get_tsutatsu` が、DB に無い条項を基本通達 4 種とも国税庁サイトから取れるようにした（#54）。これまで国税庁サイトから取れたのは消費税法基本通達だけで、法人税基本通達は存在しない URL を取りに行って `SOURCE_API_ERROR`、所得税・相続税法基本通達は `INVALID_ARGUMENT` になっていた。また、国税庁サイトから 1 節取って書き戻すと、同じ通達の他の節が `ARTICLE_NOT_FOUND` になって取れなくなっていた。仕様の差分は `specs/releases/v0.21.0/20260925-tsutatsu-live-toc/`（承認 2026-09-25、PR #59）、設計は houki-hub `docs/notes/2026-09-25-design-nta-54-tsutatsu-live-toc.md` の 4 章・6 章。DB は起動時に schema v10 へ移行し、再ダウンロードは要らない。

### Changed

- **DB の経路で `ARTICLE_NOT_FOUND` を返す条件**（SPEC-NTA-GET-TSUTATSU-005）: 条項が DB に無いとき、その通達を bulk download で全章取り込んであるときだけ `available_clauses`（最大 50 件）を返し、国税庁サイトへは取りに行かない。国税庁サイトから取って書き戻した節しか無い通達は、国税庁サイトへ進む。「全章を取り込んだ」は `tsutatsu.bulk_completed_at` で判定する（bulk download が全章を取り終えたときに書く。`onlyChapter` の実行と書き戻しでは書かない）
- **国税庁サイトから取るページの決め方**（006）: 消費税法基本通達は今までどおり `{章}/{節}.htm` を先に取り、そこに無ければ目次で選び直す（節が款に分かれていれば款のページ）。法人税基本通達は目次の章（`第12章の2`）と節（`第3節の2`、款なら属する節）の題から、所得税基本通達は「法第N条…関係」「法第N条から第M条まで…共通関係」と「〔…〕」の項目が属する見出しの題から、相続税法基本通達は「第N条《…》関係」「…及び…共通関係」の見出しの題から候補ページを選ぶ。候補が複数なら目次の順に取り、見つかったところで止める。取得して解析できたページは、見つからなかったページも DB に書き戻す
- **番号の形の検査**（008）: `clause` を通達ごとの番号の形（消基通・法基通は章-節-条、所基通・相基通は条-項と共通の通達の形）で読み、当たらなければ `INVALID_ARGUMENT` にして `hint` にその通達の形と例を書く。全角の数字・ハイフンは、国税庁サイトから取るときも半角に揃えてから読む（仕様の未決 1 の解消）。番号の形には当たるが、目次（取り直した後も）から候補ページを 1 つも決められないときも `INVALID_ARGUMENT`
- **`SOURCE_API_ERROR`**（009）: 目次・候補ページの取得が通信の失敗やサイトのエラーで失敗したときだけに出す。候補ページが存在しない（404、国税庁サイトの 404 ページへの転送）ことでは出さず、次の候補へ進む
- **候補ページのどれにも条項が無いとき**（010）: `ARTICLE_NOT_FOUND` に、取得したページにある条項番号（`available_clauses`）と、取得したページの URL（`searched_urls`、新しい項目）を入れる。`hint` に番号の形の確認・`nta_search_tsutatsu` での検索・`--bulk-download` を書き、`next_actions` に同じ 2 つを入れる
- `nta_get_tsutatsu` の `description` と `clause` の説明文（`tools/list`）を、上の振る舞いに合わせて書き替えた

### Added

- **目次の保存と取り直し**（014）: 候補ページを決めるために取得した目次の解析結果を、新しい表 `tsutatsu_toc`（目次の URL を鍵に、解析結果の JSON・取得日時・`Last-Modified`・`ETag`）に保存し、次の呼び出しでは国税庁サイトから取り直さずに使う。使い回す期間は設けない。候補を決められない・どの候補にも条項が無い・どの候補も存在しないときにだけ、1 回の呼び出しにつき 1 回、前回の `Last-Modified` / `ETag` を付けて目次を取り直す。304 なら取り直さずにエラーを返す。その呼び出しで取得したばかりの目次は取り直さない
- **1 回の呼び出しで取るページの上限**（015）: 候補ページは 10 まで（目次ページは数えない）、ページとページのあいだは 0.3 秒あける（`TSUTATSU_LIVE_FETCH`）。上限に達して見つからなければ `ARTICLE_NOT_FOUND` の `hint` に上限に達したことと、見ていない候補ページの数を書く。上限に達したときは目次を取り直さない
- 目次の解析器に 2 つ足した（bulk download の章・節の番号は変わらない）: 法人税基本通達の款の項目に、属する節の題（`parentTitle`）。所得税・相続税法基本通達の項目に、そのページに結び付く条を示す題の一覧（`articleTitles`）。同じページを指す 2 つ目以降の項目（`04/01.htm#a-02` の「法第24条…関係」、相基通 `01/01.htm` の「第2条…及び第2条の2…共通関係」）の題も持つ
- `getTsutatsu` のオプションに、国税庁サイトから取るときの上限・間隔・再試行（`maxPages` / `pageIntervalMs` / `maxRetries` / `retryBaseMs`）を足した（テストで短くする用）
- 国税庁サイトから取る処理は `src/services/tsutatsu-live.ts` にまとめた

### DB（schema v9 → v10）

- `tsutatsu` に `bulk_completed_at` を足し、`tsutatsu_toc` 表を作る。既存の DB では、bulk download が書いた節（`last_modified` か `etag` が入っている）を持つ通達を「bulk download 済み」とみなし、その節の `fetched_at` の最大値で埋める。書き戻した節しか無い通達は NULL のまま。国税庁サイトへのアクセスは発生しない

### Tests

- 受入テスト（このブランチの `test:` コミット 2 件、005・006・008・009・010・014・015）が通る。期待値は変えていない
- `src/services/tsutatsu-live.test.ts`（番号の読み方・目次の題からの条の読み方・候補ページの選び方・目次の保存）、bulk download の `bulk_completed_at` の 2 件、schema v9 → v10 の 5 件を足した
- schema の既存テスト 3 件（v4 → v5、v7 → v8、v8 → v9 の「schema_version が最新になる」）の `expect(SCHEMA_VERSION).toBe(9)` を `toBe(10)` にした。v10 を足したことで最新の番号が変わったため

## [0.20.3] - 2026-09-24

**patch リリース** — `nta_get_tsutatsu` の `clause` の説明文を、通達ごとの番号の形に合わせた。振る舞いは変わらない。

### Changed

- **`nta_get_tsutatsu` の `clause` の説明文**（`tools/list` の `inputSchema.properties.clause.description`）: 「例: "5-1-9", "11-2-10"（章-項-号 形式）」を、通達ごとの番号の形と例に書き替えた。消費税法基本通達・法人税基本通達は章-節-条、所得税基本通達・相続税法基本通達は条-項（複数の条に共通する通達は `23~35共-6` / `1の3・1の4共-1`）。所得税基本通達・相続税法基本通達の番号を、LLM が消費税法基本通達の形に作り替えて渡すのを防ぐため。受け付ける形・振る舞いは変わらない（仕様の差分 `specs/releases/v0.20.3/20260924-tsutatsu-clause-forms/`。当時は `specs/changes/` に置いていた）

## [0.20.2] - 2026-09-21

**patch リリース** — 0.20.1 の「見つかったこと」の対応。改正通達と事務運営指針の `fullText` に入っていた、サイト共通の案内文「※PDFファイルが開けない、印刷できないなどの場合はこちらをご覧ください。」を除いた（#45 の続き）。DB に入っている本文は起動時に直り、再ダウンロードは要らない。

### Fixed

- **`nta_get_kaisei_tsutatsu` / `nta_get_jimu_unei` の `fullText`**: 本文の直後にある案内文を本文の段落として拾っていた（fixture の `kaisei/0026003-067` と `jimu-unei/shotoku/shinkoku/170331` で確認）。0.20.1 で文書回答事例に入れた判定（`isNtaNavigationText`）を `parseKaiseiPage` / `parseJimuUneiPage` にも掛ける。質疑応答事例とタックスアンサーは parser が本文の要素だけを選んで組み立てるので、もともと入っていない（`taxanswer/shotoku/1120` で確認）
- **DB（schema v8 → v9）**: `doc_type IN ('kaisei', 'jimu-unei')` の `full_text` から案内文の行を除き、`content_hash` を計算し直す。v7 → v8 と同じ手順（`stripNavigationLines(db, docTypes)` に一般化）で、国税庁サイトへのアクセスは発生しない。FTS5 の索引は trigger で追随する
- `isNtaNavigationText` / `stripNtaNavigationLines` を `src/services/nta-navigation-text.ts` に移した。`bunshokaitou-parser.ts` からの再 export は残してある
- テスト: kaisei / jimu-unei の parser に 1 件ずつ、schema に v8 → v9 の 6 件を足した。v7 → v8 のテストの「他の種別」は、v9 でも触らない `tax-answer` に変えた

## [0.20.1] - 2026-09-21

**patch リリース** — 文書回答事例（本庁系）の `fullText` の末尾に、国税庁サイトの案内文「←上記照会の内容に対する回答はこちら」が混ざっていたのを直した（#45、houki-hub#32 の「契約の確認 — houki-nta-mcp」）。DB に入っている本文は起動時に直り、再ダウンロードは要らない。

### Fixed

- **`nta_get_bunshokaitou` の `fullText`**: 本庁系の別紙（`another.htm`）の末尾にある、`index.htm` へ戻るリンクの文言「←上記照会の内容に対する回答はこちら」を本文の段落として拾っていた。`shotoku/250416` の `fullText` は「以上」で終わるようになる。国税局系（`tokyo/shohi/251017`）にも同じ文言はあるが `#bodyArea` の外に置かれていて、もともと本文に入っておらず、今回も変わらない。同じ仕組みで、サイト共通の「※PDFファイルが開けない、印刷できないなどの場合はこちらをご覧ください。」（2008 年の `shotoku/081102` の別紙のように `#bodyArea` の中の `#cntPDFarea` に置かれているもの）も文書回答事例の本文に入れない（`isNtaNavigationText`: 「←」「→」で始まる行と「…はこちら」「…こちらをご覧ください」で終わる行）
- **DB（schema v7 → v8）**: `doc_type = 'bunshokaitou'` の `full_text` から上の案内文の行を除き、`content_hash` を計算し直す（`stripNtaNavigationLines`）。案内文の行を落とすだけなので、直した parser を原文に通した結果と同じになり、国税庁サイトへのアクセスは発生しない。FTS5 の索引は trigger で追随するので、`nta_search_bunshokaitou` で「回答はこちら」を検索しても本庁系の全件が当たることはなくなる。`content_hash` を計算し直すのは、次の bulk download で本庁系の全件が「更新された」と数えられないようにするため（v4 → v5 と同じ）。hash を持っていなかった行は NULL のまま。他の種別（kaisei / jimu-unei）は触らない
- テスト: parser に 3 件（本庁系の末尾が「以上」で終わる、国税局系が変わらない、`isNtaNavigationText` / `stripNtaNavigationLines`）、schema に v7 → v8 の 7 件（本文・hash・NULL の hash・他の種別・FTS5・冪等）を足した。fixture は既存の `www.nta.go.jp_law_bunshokaito_shotoku_250416_another.htm` に戻るリンクが入っているので、そのまま使った

### 見つかったこと（この版では直していない）

- 改正通達（`nta_get_kaisei_tsutatsu`）と事務運営指針（`nta_get_jimu_unei`）の `fullText` にも「※PDFファイルが開けない、印刷できないなどの場合はこちらをご覧ください。」が入っている（fixture の `kaisei/0026003-067` と `jimu-unei/shotoku/shinkoku/170331` で確認）。parser が別なので、#45 の範囲では触っていない

## [0.20.0] - 2026-09-21

**minor リリース** — 改正通達（kaisei）で「別紙 N」とだけ題した PDF を、新旧対照表本体として `comparison` で返すようにした（#44、houki-hub#32 の「見つかったこと」2・3）。DB の再投入は不要。

### Changed

- **`nta_inspect_pdf_meta` / `nta_get_kaisei_tsutatsu` の `attachedPdfs[].kind`**: `docType: "kaisei"` で、タイトルが「別紙」と番号（とサイズの「（PDF/221KB）」）だけの PDF は、応答時に `attachment` から `comparison` に付け替える（`refinePdfKindsForDoc` / `isBareAppendixTitle`）。改正通達の本文には「別紙のとおり改める」とあり、その別紙が本文の新旧対照表であることが多い（0025004-026 では「【参考】…新旧対応表」が章の構成の対応表で、本文の新旧対照表は別紙 1・別紙 2 だった）。これまでは `kind: "comparison"` で絞ると参考の対応表だけが返り、本文の新旧対照表を読まずに終わっていた。「別紙1 計算明細書」のように他の語を含む別紙と、kaisei 以外の docType は変えない。DB の `attached_pdfs_json` はそのまま
- **`comparison` の `layout_note`**: 記号の説明を実物に合わせた。改正前の側の「（同左）」は改正後と同じ文、両側の「（省略）」は改正に関係しない部分の省略。新設・削除の印は丸括弧「（新設）」「（削除）」のものと、墨付き括弧「【新設】」「【削除】」「【一部改正】」のものの 2 通りがある、と書いた（0.19.0 は丸括弧だけだった）。改正通達の「別紙 N」は本文の新旧対照表、「【参考】…対応表」は章の構成（通達番号）の対応表のことがある、も足した
- **`attachment` の `layout_note`**: 「改正通達（kaisei）の別紙は新旧対照表本体のことが多いので、改正点を探すときは comparison だけでなく別紙も読む」を足した
- **`nta_inspect_pdf_meta` の `note`**: 改正通達で `kind: "comparison"` が 0 件、`attachment` があるときは、「kind="attachment" の別紙も読んでください」を足す
- `nta_inspect_pdf_meta` の `kind` 引数の `description` に、上の補正を書いた
- テスト: `isBareAppendixTitle` / `refinePdfKindsForDoc` を 4 件、`nta_inspect_pdf_meta` を 2 件（0025004-026 を模した 4 PDF の絞り込み、0 件時の `note`）足し、既存の 3 件は「別紙」だけの見本を「別紙1 計算明細書」に変えるか、`comparison` に補正される期待値に直した

## [0.19.0] - 2026-09-21

**minor リリース** — `nta_inspect_pdf_meta` の応答を、読み手を pdf-reader-mcp に固定しない形にした（#36、houki-hub#24 の劣 5）。houki-nta-mcp は PDF の本文を読まない、という分担は変えていない。決定の経緯は houki-hub の `docs/DECISIONS.md`（2026-09-21）。

### Added

- **`attachedPdfs[].read_strategy` / `layout_note`**: kind ごとの読み方を、道具の名前を使わずに書いた。`read_strategy` は `tables`（表として取る。comparison / attachment）、`text`（本文として読む。qa-pdf / related / notice）、`sample`（先頭を見て決める。unknown）の 3 値。`layout_note` は紙面の組み方（新旧対照表なら「左右 2 列。多くは左が改正後、右が改正前。見出し行で確かめる。変更箇所に下線」）。どの PDF 読み取りツールを使っていても、この 2 つで読み方を決められる
- **`save: true`**: 返す PDF をサーバー側の保存先に取得し、`saved[]` に `{ url, path, bytes, cached }` を返す。保存先は `HOUKI_NTA_FILES_DIR`、無ければ `${XDG_CACHE_HOME:-~/.cache}/houki-nta-mcp/files/<docType>/<docId>/<ファイル名>`（houki-egov-mcp の `get_attachment` と同じ形）。同じパスにファイルがあれば再取得しない（`cached: true`）。pdf-reader-mcp の `extract_tables` / `read_text` / `summarize` は `file_path` しか受け取らず、`read_url` は読んだバイト列を保存しないため、表として取る経路にはこれが要る。取得に失敗した PDF は `saved[].error`（`HTTP 404`、`PDF ではありません（Content-Type: text/html）`、上限 50MB 超過、ネットワークエラーの文）を付けて残し、`note` に件数を書く。黙って落とさない
- **`kind` 引数**: その種別の PDF だけを返す（改正点だけ見たいときは `comparison`）。該当が無いときは `attachedPdfs: []` と、この文書にある種別を `note` に書く
- **`next_actions`**: kind ごとに 1 件（同 kind 内は先頭の PDF）+ 汎用の 1 件。`action` は houki-egov-mcp と同じ `pdf-reader-mcp:<tool>` の書式で、`example` は引数だけ（`mcp` / `tool` は入れない）。保存済みなら `extract_tables` / `read_text` / `summarize` に `file_path`、未保存なら `read_url` に `url`（新旧対照表は `split_columns: 2` 付き、unknown は `pages: "1"`）。最後の `read_pdf` は pdf-reader-mcp が無い環境向けで、`url`（保存済みなら `path` も）を使っている PDF 読み取りツールに渡す、と `reason` に書いてある
- `src/services/pdf-files.ts`（`savePdf` / `defaultFilesDir` / `pdfFileNameFromUrl`）と、そのテスト 11 件。`nta_inspect_pdf_meta` のテストは `save` / `kind` / 失敗の混在を含めて 4 件に書き直した

### Removed

- **`reader_hints`**（v0.7.1〜v0.18.3）。`next_actions` に置き換えた。`reader_hints.examples` は `extract_tables` に `args: { url }` を渡す形を示していたが、pdf-reader-mcp の `extract_tables` は `file_path` しか受け取らないので、そのままでは呼べなかった。`primary_action` / `min_pdf_reader_version` も無くした（版の条件は `next_actions[].reason` に書く程度で足りる）

### Changed

- **`nta_get_*` の Markdown の「添付 PDF」節**: 先頭の案内を「houki-nta-mcp は PDF の本文を読みません。URL のまま読むなら pdf-reader-mcp の `read_url`（新旧対照表は `split_columns: 2`）、表として取るなら `nta_inspect_pdf_meta` を `save: true` で呼び、`saved[].path` を `extract_tables` に渡す。他の PDF 読み取りツールでも url か path を渡せば同じように読める」に変え、表に「読み方」列を足した。末尾の `### pdf-reader-mcp 呼び出し例`（JSON）は、上と同じ理由（`url` を `extract_tables` に渡していた）で外し、代わりに `### 読み方` に kind ごとの `layout_note` を並べる
- `nta_inspect_pdf_meta` の `description` を、応答の 3 層（読み方の事実 / `save: true` / `next_actions`）と「読み手は固定しない」を書く形にした

## [0.18.3] - 2026-09-21

**patch リリース** — コードは変えていない。npm・公式 MCP Registry・GitHub の About に出る説明を揃えた（houki-hub#29 の続き）。

### Changed

- **npm の `description`**（`package.json`）: 日本語の 1 文のあとに英語の 1 文を付けた（日本語 → 英語の順）。npm レジストリは `description` を 255 文字で切り落とすため、0.18.2 では英語が先で日本語が「タックスア」で切れて表示されていた。今回は合計 185 文字
- **`server.json` の `description`**（公式 MCP Registry に出る英文）: 末尾の `statute` を `law` に変え、npm と同じ英語の 1 文 "Japan NTA tax notices (tsutatsu) and Q&A, marked with legal_status and linked back to the law."（94 文字。Registry の上限は 100 文字）にした。GitHub のリポジトリ検索 `japanese law mcp` は description の語に当たるため、`law` が無いと結果に出ない（2026-09-21 の実測で houki-nta-mcp だけが出ていなかった）
- GitHub の About（description・topics）は、リポジトリの設定で同じ日本語 → 英語の文に直し、topics の `mcp-serve` を `mcp-server` に直す（コードの変更ではないため、ここには記録だけ残す）

## [0.18.2] - 2026-09-20

**patch リリース** — コードは変えていない。README の 1 行目と npm の `description`、plugin の `description` から「実装する前に」を外し、このサーバーができることだけの 1 行にした。houki-egov-mcp 0.12.1 と同じ直し。

### Changed

- **README の 1 行目と npm の `description`、`.claude-plugin/plugin.json` の `description`**: 「実装する前に、国税庁の取扱いが条文とどう違うかを確かめる」を外し、「国税庁公式サイトの基本通達・改正通達・事務運営指針・文書回答事例・タックスアンサー・質疑応答事例をローカル SQLite に取り込み、FTS5 で全文検索する MCP server」にした。「実装する前に」が入っていると、実装の前にしか使えない道具に読めるため
- `server.json` の `description`（公式 MCP Registry に出る英文）は元から「実装する前に」を含まないので変えていない

## [0.18.1] - 2026-09-19

**patch リリース** — コードは変えていない。README の冒頭と npm の説明を houki-hub family で決めた仕事の 1 行に揃え、公式 MCP Registry に載せるための `mcpName` を足した。

### Docs

- **README の 1 行目と npm の `description` を揃えた**（houki-hub#22 の (c)）。「実装する前に、国税庁の取扱いが条文とどう違うかを確かめる」。family の 1 行「実装する前に、その仕様が法令のどこに触れるかを条文で確かめる」の nta 側の言い方で、「法律で決まっている」と「通達でそうなっている」を混ぜないこと、`legal_status` と根拠条文への案内を添えることを冒頭に書いた。npm の `description` は英語を先にした

### Added

- **`package.json` に `mcpName: "io.github.shuji-bonji/houki-nta-mcp"`**: 公式 MCP Registry（registry.modelcontextprotocol.io）が npm パッケージの所有確認に使う印。Registry への登録そのものは `server.json` と `mcp-publisher` で行う（この版の publish 後）

## [0.18.0] - 2026-09-18

**minor リリース** — 初めて入れた人が数分で 1 件の通達を引けるようにした（Issue #35）。全部入りは 6 種別で約 100 分かかり、そこで止まる人が多かった。取り込みの中身は変えていない。

### Added

- **`--quickstart`**: 通達 1 本（既定: 消費税法基本通達。`--tsutatsu=<正式名>` で変更可）だけを投入する。約 3〜5 分。終わると、その通達に対して `nta_search_tsutatsu` と `nta_get_tsutatsu` が使える。処理は `--bulk-download` と同じで、違いは実行前に何を入れるかを出し、完了後に次の一手（別の通達を足す / 4 種 / 全部入り）を出すこと
- **`--bulk-download-everything` の開始時に、種別ごとの件数と所要時間の目安を表示する**（`formatBulkEstimates`）。合計 約 100 分と、税目で絞る方法、`--quickstart` への案内を含む。README「初回セットアップ」の表と同じ値

### Changed

- **`--help` の並びを「まず試す → 種別を足す → 全部入り → 保守」に変えた**。これまでは `--bulk-download-everything`（約 100 分）が先頭で「推奨」と書いてあり、初めて入れた人がそこから始めていた。DB が無くても `nta_get_*` は国税庁サイトから直接取れること（検索だけは DB が要る）も `--help` に書いた
- **README の「初回セットアップ」の先頭に「まず数分で試す」を置いた**。あわせて、2 箇所に残っていた「約 50 分」を「約 100 分」に直した（表の合計と `--help` は以前から約 100 分だった）

### 背景

houki-hub#22（発見性 — 1 種類の仕事を 1 回の導入で終わらせる）の (b) 導入の時間。plugin の `dependencies`（houki-research v0.7.0）で導入の手数は 1 回になったが、入れた直後に約 100 分の取り込みが始まる状態は変わっていなかった。

## [0.17.0] - 2026-09-13

**minor リリース** — 国税庁の索引から消えた文書に印を付け、検索と取得の応答で現行の文書と区別できるようにした（Issue #30）。行は今までどおり消さない。

### Fixed

- **索引から消えた文書の件数が、常に 0 になっていた**: `computeBulkAggregation` は bulk download の前後で DB を比べて `orphanedDocs` を数えていたが、`document` テーブルの 5 種別は索引から消えた行を DELETE しない。消えた行は後の snapshot にも残るので、差は必ず空になる
  - 索引から集めた URL の集合と DB を突き合わせる形に変えた（`markOrphanedDocuments`）。`clause` テーブル（基本通達）は節ごとに DELETE してから入れ直すので、前後の差で消えた条が分かる。こちらは変えていない
  - 索引の取得に失敗した税目がある実行では、判定そのものを行わない。失敗した税目の文書が丸ごと「消えた」と判定されるため

### Added

- **`document` に `orphaned_at` 列を足し、SCHEMA_VERSION を 6 → 7 に上げた**: 索引から消えたことを最初に確認した日時を入れる。NULL は索引にあることを表す
  - 移行は列を足すだけで、既存の行は NULL のまま残る。**国税庁サイトへの再アクセスは発生しない**。印が付くのは次の `--bulk-download-*` のとき
  - 次の実行で索引に戻っていれば、印を外す（国税庁サイトの一時的な不整合や、世代ディレクトリの移行中に消えたように見える場合があるため）
  - 索引にある文書と題名が一致する行には印を付けない。世代ディレクトリの移行（`sozoku` → `sozoku2` など）で doc_id が変わっただけの文書を、消えたと数えないため
  - 索引の URL に無くても、その実行で `fetched_at` が更新された行には印を付けない。索引の URL からリダイレクトされて `source_url` が変わった行を、消えたと数えないため
- **応答で索引の状態を返す**: 検索 5 ツール（`nta_search_kaisei_tsutatsu` / `nta_search_jimu_unei` / `nta_search_bunshokaitou` / `nta_search_tax_answer` / `nta_search_qa`）の各件に `index_status: "removed_from_index"` と `orphaned_at` が付き、`search_notes` に「N 件のうち M 件は索引から外れています」の 1 行が入る
  - **検索結果からは除外しない**。除外すると、過去の課税期間を調べたい利用者が引けなくなる
  - 取得 5 ツール（`nta_get_kaisei_tsutatsu` / `nta_get_jimu_unei` / `nta_get_bunshokaitou` / `nta_get_tax_answer` / `nta_get_qa`）は `index_status` / `orphaned_at` に加えて `notice`（現在の取扱いは最新の通達で確認する旨）を返す。Markdown 形式では「索引の状態」の行と注記が入る
  - 絞り込みの引数（索引にあるものだけ / 消えたものだけ）は足していない。まず印と注記だけで様子を見る

## [0.16.0] - 2026-09-13

**minor リリース** — `nta_get_qa` と `nta_get_tax_answer` がローカル DB を見ずに毎回国税庁サイトを取りに行っていた問題を直し、説明を実態に合わせた（Issue #29）。

### Changed

- **`nta_get_qa` / `nta_get_tax_answer` がローカル DB を先に引くようにした**: `nta_get_tsutatsu` と同じ「DB を先に引く → 無ければ国税庁サイトから取得 → DB へ書き戻す」流れに揃えた
  - 症状: `--bulk-download-tax-answer` に約 15 分かけて DB を作っても、`nta_get_tax_answer` の `fetchedAt` は実行時刻のままで、毎回 ~700ms かかっていた。国税庁サイトが落ちていると、DB に本文があるのに取得だけ失敗した
  - 応答に `source`（`"db"` / `"live"`）が付く。Markdown 形式では末尾に「取得元」の行が増える
- **`document` に `structured_json` 列を足し、SCHEMA_VERSION を 5 → 6 に上げた**: `full_text` は見出しを含む平文なので、そこからは段落の区切りや節の構造を戻せない。`--bulk-download-qa` / `--bulk-download-tax-answer` がパース結果をこの列に入れ、取得ツールが国税庁サイトから取ったときと同じ構造で返す
  - 移行は列を足すだけで、既存の行は NULL のまま残る。**国税庁サイトへの再アクセスは発生しない**
  - NULL の行は取得ツールが 1 度引いたときに埋まる。`--bulk-download-qa` / `--bulk-download-tax-answer` を実行しても埋まる（この 2 種別では、構造を持たない行は条件付き GET を使わずに 200 で取り直す。304 では本文が返らずパースできないため）
  - `content_hash` の計算には `structured_json` を含めない。含めると移行直後の bulk download が全件を「更新された」と数える
- **README とサイトの「DB-first → live fallback」という書き方をやめた**: 6 つの取得ツールを 1 つの言い方でまとめると、実態と食い違う。README に「取得ツールが DB をどう使うか」の表を置き、ツールごとに書いた
  - 実際にこの通りだったのは `nta_get_tsutatsu` だけだった。改正通達・事務運営指針・文書回答事例は DB に無ければ `DOC_NOT_FOUND` を返し（この 3 つは docId から URL を組み立てるのに税目フォルダの世代差を解く必要があるため、今回も国税庁サイトへは取りに行かない）、質疑応答事例・タックスアンサーは DB があっても毎回取得していた

### Internal

- `content_hash` の計算式と `full_text` の組み立てを、bulk download と取得ツールで共有した（`computeDocumentHash` / `buildQaFullText` / `buildTaxAnswerFullText`）。式が分かれると、取得ツールが書いた行を次の bulk download が「内容が変わった」と誤って数える
- `content_hash` の計算式は 5 つの bulk-downloader に同じものが 5 本あり、質疑応答事例・タックスアンサーの 2 本だけ題名の正規化を呼んでいなかった。`document-writeback.ts` の 1 本にまとめた（題名の正規化は冪等なので、どの経路から呼んでも今までと同じ値が出る）

## [0.15.0] - 2026-09-12

**minor リリース** — 全角英字が半角にならず、`ＮＩＳＡ` と `NISA` で検索結果が分断されていた問題を直した（Issue #27）。既存 DB は起動時に一度だけ入れ直す。

### Fixed

- **正規化を houki-abbreviations の共通実装に揃える**: `src/services/text-normalize.ts` の独自実装をやめ、`@shuji-bonji/houki-abbreviations` の `normalizeJpText` / `normalizeSearchQuery` を再 export する形にした。独自実装は全角数字・ハイフン・チルダ・全角スペースだけを半角にしていて、**全角英字（`Ａ-Ｚ` `ａ-ｚ`）を残していた**
  - 症状: `nta_search_tax_answer` で `NISA` は 3 件（1535 / 1464 / 1474）、`ＮＩＳＡ` は 1 件（3105）を返し、**重なりが無かった**。`e-Tax` と `ｅ－Ｔａｘ` も同様。国税庁の HTML 自体が両方の表記を混ぜているため、どちらで打っても取りこぼしていた
  - `normalizeClauseNumber`（条番号から空白を全部落とす）は houki-nta-mcp 固有なので `text-normalize.ts` に残した
  - 依存の版は変えていない（`^0.4.1`。この 2 関数は 0.3.0 からある）

### Changed

- **SCHEMA_VERSION を 4 → 5 に上げ、既存 DB を起動時に入れ直す**: `clause` の条番号・題名・本文・段落 JSON、`section` の題名、`document` の題名・本文を新しい正規化で UPDATE する。FTS5 は trigger で追随するので索引も入れ替わる
  - **国税庁サイトへの再アクセスは発生しない**。古い正規化の変換は新しい正規化の変換の部分集合で互いに干渉しないため、保存済みの文字列にもう一度通せば原文から通したのと同じ結果になる
  - `document` の `content_hash` は入れ直した文字列で計算し直す。こうしないと次の bulk DL で全件が「更新された」と判定される
  - `section` の `content_hash` は NULL（未計算）に戻す。この hash は配下 clause の並び順に依存し、その順序を DB から復元できないため。次の bulk DL でその節だけ入れ直され、hash が付き直る
  - v3 の DB からも v3 → v4 → v5 と順に進む

### Tests

- `text-normalize.test.ts`: 全角英字・検索クエリの小文字化・前後空白・冪等性で 5 ケース追加
- `schema.test.ts`: v4 相当の DB を作って移行を走らせ、条番号・題名・本文・段落 JSON が半角になること、半角キーワードで FTS5 が引けること、`document` の `content_hash` が bulk downloader と同じ式で計算し直されること、`section` の `content_hash` が NULL に戻ること、二度開いても変わらないことを確認する 6 ケース追加

### 関連

- [Issue #27](https://github.com/shuji-bonji/houki-nta-mcp/issues/27)

## [0.14.2] - 2026-09-12

**patch リリース** — bulk download の税目フラグが値を検証していなかった問題を直した（Issue #25）。打ち間違えると、何も投入されないまま正常終了していた。

### Fixed

- **`--bunsho-taxonomy` / `--tax-answer-taxonomy` / `--qa-topic` の値を検証する**: それぞれ `BUNSHO_MAIN_TAXONOMIES`・`TAX_ANSWER_FOLDER_MAP` の値・`QA_TOPICS` と照合し、一覧に無い値があれば、何も投入せず使える値を stderr に出して終了コード 1 で終わる（MCP サーバーも起動しない）。複数指定（`--qa-topic=shohi,zzz`）でも、1 つでも誤っていれば止める
  - `--bunsho-taxonomy` は国税局の表記（`souzoku` / `gensenshotoku` / `joto_sanrin`）も受け付け、`bunshoMainTaxonomy()` で本庁の表記に直してから索引を絞り込む。検索ツールが v0.14.0 から両方の表記を受け付けるのに合わせた
  - `--qa-topic` の `as QaTopic[]`（検証なしの型付け）をやめた
- **`--help` に使える値を載せた**: 3 つのフラグそれぞれの行に一覧を出す

### Tests

- 9 件追加（正しい値・別表記の正規化・不明な値・複数指定・`--help`・エラー文）。合計 **625 tests**（4 skipped）

### 利用側への影響

- これまで黙って 0 件で終わっていた指定が、エラーで止まる。正しい指定の動きは変わらない

## [0.14.1] - 2026-09-12

**patch リリース** — 取得系の 3 ツール（`nta_get_kaisei_tsutatsu` / `nta_get_jimu_unei` / `nta_get_bunshokaitou`）が、docId を打ち間違えただけでも「DB に未投入です」と返して bulk download を案内していた問題を直した。Issue #23（検索 5 ツールの 0 件）と同じ分け方を取得系にも適用する。

### Fixed

- **取得系の docId 未発見を 2 つに分ける**: `explainDocIdNotFound()` を追加し、その種別の文書が DB に 1 件もないときだけ投入を案内する（`next_actions` は `cli_bulk_download`、`hint` に DB のパスと `HOUKI_NTA_DB_PATH` / `XDG_CACHE_HOME`）。文書はあるが docId が無いときは「見つかりません」と返し、`available_doc_ids`（新しい順に 30 件）と検索ツールへの `next_actions`（`nta_search_kaisei_tsutatsu` など）を付ける。`code` は変えない（改正通達・事務運営指針は `TSUTATSU_NOT_FOUND`、文書回答事例は `DOC_NOT_FOUND`）。エラー応答に `tool`（呼ばれた取得ツール名）が入る

### Docs

- README のエラー応答の例を v0.14.1 の実際の応答に差し替え、「docId が見つからないとき」の節を追加

### Tests

- 12 件追加（3 ツール × 種別 0 件 / docId 誤り / 別種別だけの DB / 既存 docId）。合計 **616 tests**（4 skipped）

### 利用側への影響

- docId の誤りに対して bulk download を案内しなくなる。`next_actions[0].action` が `cli_bulk_download` かどうかで、投入が必要なのか docId が誤っているのかを判別できる

## [0.14.0] - 2026-09-12

**minor リリース** — ツールの引数を inputSchema で厳密に扱い（未知の引数はエラー）、`nta_search_tsutatsu` の使われていなかった `type` / `domain` を削除した。あわせて、文書回答事例の税目の別表記をまとめて検索し、質疑応答事例の枝番号の号を `next_actions` に渡すようにした。houki-egov-mcp v0.6.0 と同じ仕組み。

### Changed

- **inputSchema に無い引数は `INVALID_ARGUMENT`**: すべてのツールの inputSchema に `additionalProperties: false` を付けた。これまでは受け取って捨てていた。`detail.issues[].path` にその引数名が入る
- **`nta_search_tsutatsu` の `type` / `domain` を inputSchema から削除**: `searchTsutatsu()` はどちらも使っておらず、指定しても絞り込まれなかった。v0.14.0 から送ると `INVALID_ARGUMENT`
- **ツールの引数の型を inputSchema から導く**: `src/tools/tool-args.ts` を追加（houki-egov-mcp v0.6.0 と同じ形。INVALID_ARGUMENT に `tool` を入れる点だけ違う）。inputSchema を `as const` で書き、[json-schema-to-ts](https://github.com/ThomasAribart/json-schema-to-ts) の `FromSchema` で引数の型を導く。`src/types/index.ts` の手書きの引数の interface はやめた
  - `toolHandlers` を `Record<string, (args: any) => …>` から `Record<string, ToolHandler>`（引数は `unknown`）にした。`bindTool()` が inputSchema で検証してから handler に渡す。server.ts の `validateArgs()` は `bindTool()` に移した
  - biome の `noExplicitAny` の warning が 0 件になった
  - `json-schema-to-ts` は型だけを使うので devDependencies
- **文書回答事例の税目の別表記をまとめて検索**: 国税局のページ（`/about/organization/{局}/bunshokaito/…`）は本庁と違う税目フォルダ名を使うことがあり、同じ税目が `sozoku` と `souzoku`、`gensen` と `gensenshotoku`、`joto-sanrin` と `joto_sanrin` に分かれていた。`taxonomy` にどちらを指定しても両方を探し、`search_notes` にその旨を書く（`BUNSHO_TAXONOMY_GROUPS` / `expandBunshoTaxonomy()`）。DB の値は変えないので、取り込み直しは不要
  - 税目の範囲に文書が無いときの `--bunsho-taxonomy=<値>` の案内は、国税局の表記を本庁の表記に直し（`souzoku` → `sozoku`）、本庁の索引に無い値（綴り間違いなど）では出さない（`bunshoMainTaxonomy()`）
  - `countDocuments()` / `searchDocumentFts()` の `taxonomy` に配列も渡せるようにした
- **質疑応答事例の枝番号の号を `item` に入れる**: 「法人税法第2条第12号の8」は `related_laws` の `item: "12の8"`（文字列）にし、`next_actions` の `get_law` にも渡す。v0.13.0 までは枝番号の号を `item` に入れていなかった。`get_law` が文字列の `item` を受け付けるのは **houki-egov-mcp v0.6.0 以上**。`related_laws[].item` の型は `number | string` になる

### Tests

- 10 件追加（server の `additionalProperties` / 未知の引数 2 件、税目の別表記 7 件、枝番号の号 1 件）。合計 **604 tests**（見込み）

### 利用側への影響

- inputSchema に無い引数を送っていた場合は `INVALID_ARGUMENT` になる。`nta_search_tsutatsu` に `type` / `domain` を送っていた場合は外す（もともと効いていなかった）
- `related_laws[].item` が文字列のことがある（枝番号の号）。`get_law` に渡すときは houki-egov-mcp v0.6.0 以上を使う

## [0.13.0] - 2026-09-12

**minor リリース** — 文書系の検索 5 ツールが 0 件のとき、その種別の文書が DB に無いのか、キーワードに合う文書が無いだけなのかを分けて返すようにした（Issue #23）。その種別の文書が DB に 1 件も無いときは、これまでの成功（`results: []`）ではなくエラー `DOC_NOT_FOUND` を返すため minor。あわせて、`nta_search_qa` の `domain` を指定すると必ず 0 件になっていた問題を直し、税目で絞る `topic` を追加した。

### Changed

- **その種別の文書が DB に 1 件も無いときはエラー `DOC_NOT_FOUND`**（`nta_search_qa` / `nta_search_tax_answer` / `nta_search_kaisei_tsutatsu` / `nta_search_jimu_unei` / `nta_search_bunshokaitou`）。`error` に「「該当なし」という結果ではありません」と書き、`hint` に MCP サーバーが開いている DB ファイルのパス・投入コマンド・環境変数（`HOUKI_NTA_DB_PATH` / `XDG_CACHE_HOME`）の確認を、`next_actions` に `cli_bulk_download`（`houki-nta-mcp --bulk-download-qa` など）を入れる。`nta_search_tsutatsu` の `TSUTATSU_NOT_FOUND` と同じ扱い。エラーコードは family 語彙の既存の `DOC_NOT_FOUND`
- **文書はあるが 0 件のときの `hint` を理由ごとに分けた**（応答は従来どおり `results: []`）
  - 税目の絞り込み（`topic` / `taxonomy`）の範囲に文書が無い: 絞り込みを外すよう案内し、`available_taxonomies`（その種別の文書が持つ税目の一覧）を付ける。質疑応答事例と文書回答事例は、`--qa-topic` / `--bunsho-taxonomy` での追加投入コマンドも書く
  - `hasPdf` の条件に合う文書が無い: `hasPdf` を外すよう案内する
  - キーワードに合わない: 「該当なし」と、検索した文書の件数（例: 「DB の質疑応答事例 1,841 件に」。絞り込みがあれば「DB の質疑応答事例（topic="inshi"）243 件に」）を書き、`freshness` を付ける
- 件数を数えるのは検索が 0 件のときだけ（`countDocuments()` / `listDocumentTaxonomies()` を `src/services/db-search.ts` に追加、判定は `src/tools/handlers.ts` の `explainDocZeroHits()`）
- 5 ツールの説明（`tools/list` の `description`）に、DB に無いときは `DOC_NOT_FOUND` を返すことを追記
- `NEXT_ACTIONS.bulkDownloadDocs(flag)` を追加（`bulkDownload()` は基本通達用の `--bulk-download --tsutatsu=…`）
- **stderr のログ**: `meta` を JSON で書ける値に限った（`src/utils/logger.ts` の `JsonObject`）。bulk download の失敗ログの `meta.error` は、文字列（`err.message`）から `{ name, message }` のオブジェクトに変わる。`logger.error` は `catch` で受け取った値をそのまま受け付け、`stack` も出す
- 文字列の連結（`+`）をテンプレートリテラルにそろえた（出力される文字列は変わらない）

### Added

- **`nta_search_qa` の `topic`**: 税目で絞り込む（`QA_TOPICS` の enum。`--qa-topic` と同じ値）

### Fixed

- **`nta_search_qa` の `domain` を指定すると必ず 0 件だった** — `domain` の enum は分野（houki-abbreviations の `DOMAINS`: `tax` / `labor` / …）なのに、検索は質疑応答事例の `taxonomy`（`shotoku` / `shohi` / …）と比べていた。v0.12.0 の実測（2026-09-11、1,841 件の DB）: 「軽減税率」は `domain` なしで 3 件、`domain: "tax"` で 0 件。質疑応答事例はすべて税務なので、`domain: "tax"` は絞り込まず、それ以外の値は DB を見ずに 0 件と `topic` の案内を返す
- **`--help` の `--bulk-download-everything` の説明が 4 種別のままだった** — 実装はタックスアンサーと質疑応答事例を含む 6 種別を投入する。説明と所要時間の目安（約 100 分）を直し、進行表示の `(1/4)`〜`(3/4)` を `(1/6)`〜`(3/6)` にそろえた

### Tests

- `src/tools/doc-search-zero-hit.test.ts` を追加（19 件）: 5 ツールの空 DB（`DOC_NOT_FOUND`・`next_actions`・DB のパス）、他の種別だけが入った DB、税目の絞り込み、`hasPdf`、キーワード不一致、`topic`、`domain`
- `handlers.test.ts` の空 DB の 2 件を `DOC_NOT_FOUND` を確かめる形に変更。合計 **594 tests**（見込み）

### 利用側への影響

- `results: []` と `hint` の文言で「DB 未投入」を判定していた場合は、`code === "DOC_NOT_FOUND"` で判定する
- `nta_search_qa` で `domain` を使っていた場合は、税目で絞るなら `topic` に置き換える

## [0.12.0] - 2026-09-11

**minor リリース** — 質疑応答事例（`nta_get_qa`）の【関係法令通達】欄を法令と通達の参照に分け、根拠の条文へ案内するようにしました（Issue #22。Issue #20 の提案 3 を切り出したもの）。あわせて、ページ下部の「注記」が関係法令や回答に混ざっていた問題を直しました。引数は変わりません。応答にフィールドが増えます。

### Added

- **`related_laws` / `related_tsutatsu`**: `nta_get_qa`（`format: "json"`）の応答に、【関係法令通達】欄を分けた参照を載せる（`src/services/related-law-parser.ts` の `parseRelatedReferences()`）。法令は `law_name` / `article`（houki-egov-mcp の `get_law` と同じ「57の2」の形）/ `paragraph` / `item` / `appendix`（別表）、通達は `name` / `clause`。どちらも元の要素を `raw` に残す
  - 「所得税法第27条、第34条」の「第34条」は直前の法令の条、「、第9項」は直前の条の項、「、第12号」は直前の条・項の号、「、3-3」「、185」は直前の通達の番号として読む
  - 「第12号の8」のような枝番号の号は `item` に入れない（数値で表せないため。`raw` で確かめる）
  - 告示・説明文・「［参考］」など法令と通達として読めない要素は入れない。読めない要素の後ろの「第52条」のような続きも、法令名が分からないので読まない
  - 箇条書きの番号（「1 相続税法第23条」）は法令名に含めない。区切りが抜けた「消費税法施行令第45条第3項消費税法基本通達…」は法令と通達に分ける
- **成功時の `next_actions`**: 条まで読めた法令は houki-egov-mcp の `get_law`（`law_name` / `article` / `paragraph` / `item` をそのまま渡せる）、基本通達 4 種で番号まで読めたものは `nta_get_tsutatsu`（番号の後ろの「(4)」のような細目は除く）へ案内する。条約（通称で e-Gov の法令名と一致しない）と改正前の法令（「旧所得税法」「改正前厚生年金保険法」。`get_law` は現行の条文を返す）は案内しない。同じ案内は 1 回だけ
- **`qa.notice` / `qa.basisDate`**: ページ下部の「注記」の本文（作成時点と、一般的な回答であり具体的な取引に当てはめると異なる課税関係が生じうる旨の断り書き）と、「令和7年8月1日現在の法令・通達等に基づいて作成」から取った作成基準日（例: `2025-08-01`）
- Markdown 応答（既定）に「## 注記（国税庁）」の節を追加
- `nta_get_qa` のツール説明（`tools/list` の `description`）に上のフィールドを追記
- テスト 20 件を追加（`related-law-parser.test.ts` 16 件、`qa-parser.test.ts` 3 件、`handlers.test.ts` 1 件。合計 **575 tests**）

### Fixed

- **「注記」が `relatedLaws` に混ざっていた** — 注記（`<p class="red"><strong>注記<br>…`）の後ろには見出し（`<h2>`）が無いので、最後の節の段落として拾われていた。ローカル DB の 1,834 件すべてで、`relatedLaws` の最後の要素が注記だった。【関係法令通達】欄の無いページ（3 件）では `answer` に混ざっていた。どの節からも外して `qa.notice` に分けた

### 分解できた割合

2026-09-11 に、ローカル DB の質疑応答事例 1,841 件のうち【関係法令通達】欄のある 1,834 件で測った。

| | 件数 |
| --- | --- |
| 欄を「、」と改行で区切った要素 | 5,059 |
| 法令として読み取れた要素 | 3,380（うち条まで 3,206、別表 174） |
| 通達として読み取れた要素 | 1,387 |
| 読み取れなかった要素 | 292（5.8%） |
| 欄の全要素を読み取れた事例 | 1,652 / 1,834（90.1%） |
| `next_actions` の数（事例あたり） | 0 件が 373 事例、1〜3 件が 1,163 事例、10 件以上が 18 事例 |

### ローカル DB について

- `--bulk-download-qa` で取り込む本文（`full_text`）から注記が外れる。既存の DB に反映するには `houki-nta-mcp --bulk-download-qa --refresh` を実行する。全事例の `content_hash` が変わるため、health check が「一斉更新」を warn するが、解析結果が変わったためで国税庁側の異常ではない
- `nta_get_qa` は常に国税庁サイトから取得して解析するので、DB を取り直さなくても新しいフィールドは返る
- 検索（`nta_search_qa`）の結果には `related_laws` を付けていない。事例ごとの参照は `nta_get_qa` で取る

## [0.11.1] - 2026-09-11

**patch リリース** — 通称（「適格請求書発行事業者」「軽減税率」など）で検索したときに、キーワードを含まない文書が結果に混ざり、含む文書が押し出されていた問題の修正（Issue #21）。引数と応答のフィールドは変わりません。検索結果の中身と、`search_notes` の注記が変わります。

### Fixed

- **通称の OR 展開で関係の薄い文書が混ざっていた** — キーワードが houki-abbreviations の通称（`aliases`。例: 「適格請求書発行事業者」→ 消費税法）に当たると、`("適格請求書発行事業者") OR ("消費税法")` で検索していた。「消費税法」は通達・質疑応答事例の本文にほぼ必ず出てくるため、「消費税法」が出てくるだけの文書が混ざった。並べ替え（`computeRelevance()`）は元のキーワードを含むかを見ていないので、基本通達では含む条項より上に来ることもあった。実測（v0.11.0、2026-09-11）: `nta_search_tsutatsu` で「適格請求書発行事業者」を limit 30 で検索すると、含む条項 32 件のうち 9 件が外れ、含まない条項が 7 件入っていた。`nta_search_qa` では limit 15 のうち 3 件が含まない事例だった
- 通称は **元の語で 0 件のときだけ** 正式名に展開するようにした（`searchWithAliasFallback()`）。展開が必要なのは「インボイス」のように本文に出てこない通称で 0 件になる場合（Issue #14）だけで、その場合の動きは変わらない
- 略称そのもの（「消基通」→ 消費税法基本通達、「消法」→ 消費税法）は、同じものを指すのでこれまでどおり常に展開する。`buildFtsQueryWithAbbreviation()` の戻り値に `expansionKind`（`'abbreviation'` / `'alias'`）を足して区別する
- 基本通達（`searchClauseFts()`）と、改正通達・事務運営指針・文書回答事例・タックスアンサー・質疑応答事例（`searchDocumentFts()`）の両方に同じ規則を入れた。検索ツール 6 つすべてが対象
- `scoreReasons` の `abbreviation expanded: … → …` は、実際に展開したときだけ付く。v0.11.0 までは通称に当たった時点で全 hit に付き、どの hit が展開で拾われたかを区別できなかった

### Added

- 通称を 0 件のため展開したときは、応答の `search_notes` に「"インボイス" を含む文書は見つかりませんでした。…"消費税法" を含む文書に広げて検索しました。…」と入れる（`describeExpansionNotes()`）。`search_notes` は v0.10.1（Issue #18）からあるフィールドで、応答の形は変わらない
- ハンドラ用に `searchClauseFtsWithExpansion()` / `searchDocumentFtsWithExpansion()` を追加（hits と、実際に行った展開を返す）。`searchClauseFts()` / `searchDocumentFts()` は従来どおり配列を返す
- テスト 12 件を追加（`db-search.test.ts` 10 件、`handlers.test.ts` 2 件。合計 **555 tests**）。「インボイス」で 0 件にならないこと（Issue #14 の回帰）を含む

### Notes

- v0.9.2 の CHANGELOG にある「Phase 6-1 の re-rank で『インボイス』自体を含む文書が score 上位に並ぶ」は、実装にその処理が無かった。v0.11.1 では、元の語で当たる文書があるときは展開しないことで同じ目的を満たす
- v0.11.0 の CHANGELOG と `src/constants.ts` のコメントにある「2026-09-10 に確認」は、JST では 2026-09-11 の確認でした（UTC の日付を書いていた）。コメントを直した

## [0.11.0] - 2026-09-11

**minor リリース** — 基本通達の応答から、その通達が解釈している法律の条文へたどれるようにします（Issue #20）。応答にフィールドが増えます。既存のフィールドと引数は変わりません。

### Added

- **`base_laws`**: `nta_get_tsutatsu`（`format: "json"`、DB 経路・ライブ経路の両方）に、基本通達 4 種が解釈している法律・政令・省令を配列で載せる（例: 消費税法基本通達 → `["消費税法", "消費税法施行令", "消費税法施行規則"]`）。値は houki-egov-mcp の `get_law` に `law_name` としてそのまま渡せる正式名で、2026-09-10 に houki-egov-mcp の `search_law` で 12 件とも見つかることを確認した。対応表は `src/constants.ts` の `TSUTATSU_BASE_LAWS`。条番号は付けない（通達の項と法律の条の対応は一律ではないため）
- **`base_laws_by_tsutatsu`**: `nta_search_tsutatsu` の応答に、検索結果に現れた通達 → 法律・政令・省令の対応表を 1 回だけ載せる（例: `{ "法人税基本通達": [...], "所得税基本通達": [...] }`）。対応は通達単位の事実なので hit ごとには付けない。hit ごとに置くと「その条項がこの法令に基づく」と読めてしまううえ、応答の文字数が 2〜3 割増える（limit 30・1 通達の試算で +21%。対応表なら +3%）。`nta_get_tsutatsu` の `base_laws`（配列）と型が違うので名前を分けた
- **成功時の `next_actions`**: 上の 2 ツールの成功時の応答に、houki-egov-mcp の `get_law` を案内する `{ action: "delegate_to_mcp", reason: "通達は国民・裁判所を拘束しない。根拠は法律本文で確認する", example: { mcp: "houki-egov", tool: "get_law", law_name } }` を付ける。`nta_get_tsutatsu` は 1 件（`base_laws` の先頭の法律）、`nta_search_tsutatsu` は hits に現れた通達ごとに 1 件（同じ法律は 1 回だけ）。0 件のときは付けない。これまで `next_actions` はエラー応答だけに付けていたが、houki-egov-mcp も `search_fulltext` の `api-fallback` 応答（エラーではない）で `next_actions` を返しており、family の前例に合わせた
- **Markdown 応答**: `nta_get_tsutatsu` の既定（`format: "markdown"`）では、出典・取得日時の後に「解釈の対象になる法律: 消費税法 / 消費税法施行令 / 消費税法施行規則（houki-egov-mcp の get_law で本文を確認できます）」の行を入れる
- `nta_search_tsutatsu` / `nta_get_tsutatsu` のツール説明（`tools/list` の `description`）に上の 2 フィールドを追記
- テスト 7 件を追加（`handlers.test.ts` 5 件、`constants.test.ts` 2 件。合計 **543 tests**）

### Not in this release

- 質疑応答事例・タックスアンサーの `relatedLaws`（【関係法令通達】欄の文字列）を法令名と条番号に分けること（Issue #20 の提案 3）。表記ゆれが大きいため別に扱う

## [0.10.4] - 2026-09-08

**patch リリース** — `--refresh` が基本通達以外の 5 種別に効いていなかった問題の修正。v0.10.3 の文書回答事例の再投入で `--bulk-download-everything --refresh` を実行したところ、文書回答事例 510 件がすべて `304 Not Modified` で parse をスキップし、新しいパーサーが一度も走らなかったことで発覚しました。ツール一覧・応答の形は変わりません。

### Fixed

- **国税局系の文書回答事例で回答年月日と別紙が取れていなかった**（v0.10.3 の実機確認で発覚）— 国税局系のページは回答の行が `<td>回答年月日</td><td>令和7年10月17日</td><td>回答者</td><td>…</td>` と `<td>` だけで書かれ、本庁系の `<th>` / `<td>` 対を前提にした判定では `issuedAt` が取れなかった。`<th>` と `<td>` を文書順に並べ、「回答年月日」の次のセルから取るようにした。また別紙が `another.htm` ではなく `01.htm#a01` 〜 `#a03` の形（1 ページ・アンカー違い）なので、`extractBunshoAppendixUrls()` を「リンクの文字に別紙が入っている同一ディレクトリの .htm」で拾い、フラグメントを落として重複を除くようにした
- **別紙の本文が `<ol>` / `<li>` で書かれている場合に落ちていた** — 国税局系の別紙は照会の趣旨・事実関係が箇条書きで、`<p>` しか集めていなかったため 380 文字しか取れなかった。入れ子の `ol` / `ul` を除いた各 `li` の自分の文を段落として集めるようにした（親項目の導入文と子項目が両方残る）。ページ下部の案内リンクのような「中身がリンク 1 本だけ」の `li` は落とす
- **`--refresh` が改正通達・事務運営指針・文書回答事例・タックスアンサー・質疑応答事例に渡っていなかった** — v0.10.2 で `forceReload: args.refresh` を渡すようにしたのは `bulkDownloadTsutatsu()` の 3 呼び出しだけで、`bulkDownloadKaisei()` / `bulkDownloadJimuUnei()` / `bulkDownloadBunshokaitou()` / `bulkDownloadTaxAnswer()` / `bulkDownloadQa()` には渡していなかった（downloader 側は 5 つとも `forceReload` を受け取れる作りだった）。そのため `--refresh` を付けても条件付き取得（`If-Modified-Since`）のままで、国税庁サイトが `304` を返す文書は再解析されなかった。5 か所すべてに `forceReload: args.refresh` を渡すように修正
- `src/cli.test.ts` に 5 種別 × `--refresh` あり / なし と `--bulk-download-everything --refresh` の 11 件を追加。`bunshokaitou-parser.test.ts` に国税局系（`tokyo/shohi/251017` の `index.htm` + `01.htm`）の 4 件を追加（合計 **536 tests**）

### 再投入したときのログの読み方

パーサーを変えた後の `--refresh` では全文書の `content_hash` が変わるため、集計が `updatedDocs=487/510 (95.5% 一斉更新)` のようになり、health check が「構造変質の疑い」を warn します。これは国税庁側の異常ではなく、こちらの解析結果が変わったことを見ているだけです。`failRate: 0` で `304: 0` なら想定どおりで、逆に `304` が総数のままなら `--refresh` が効いていません。

### 再投入について

v0.10.3 の文書回答事例の本文（表と別紙）を DB に入れるには、**v0.10.4 で** `houki-nta-mcp --bulk-download-bunshokaitou --refresh` を実行してください。v0.10.3 で `--refresh` を付けて実行した場合も、文書回答事例は更新されていません（`304: 510, 更新: 0` のログが出ていればそれです）。

## [0.10.3] - 2026-09-08

**patch リリース** — 文書回答事例（`nta_get_bunshokaitou` / `nta_search_bunshokaitou`）の本文が「〔照会〕」「〔回答〕」の見出しだけになっていた問題の修正。ツール一覧・引数・応答の形は変わりません。`fullText` の中身と `issuedAt` が変わります。houki-hub のツールリファレンス用に応答を実測して見つかりました。

### Fixed

- **文書回答事例の本文が取り込まれていなかった** — 国税庁の個別事例ページは `〔照会〕` `〔回答〕` の見出しの下が `<table class="kaito">` で、照会者・関係する法令条項等・添付書類・回答年月日・回答者・回答内容はすべて `<th>` / `<td>` に入っている。パーサーは `<p>` / `<h2>` / `<h3>` しか集めていなかったため、`fullText` が見出し 2 行だけになり、`nta_search_bunshokaitou` は題名の語でしか当たらなかった（「適格請求書」「電子帳簿」で 0 件）。表の各行を「見出し: 値」の 1 行にして取り込むようにした。2008 年の文書（`shotoku/081102`）と 2025 年の文書（`shotoku/250416`）で同じ構造を確認
- **`issuedAt` が `null` だった** — 回答の表の「回答年月日」（例: 令和7年4月7日）から取るようにした（`2025-04-07`）。表に無いときは従来どおり先頭段落・タイトルから
- **「別紙」（`another.htm`）を読んでいなかった** — 照会の趣旨・事実関係・理由は表に「別紙のとおり」とだけあり、本文は同じディレクトリの `another.htm` にある。`--bulk-download-bunshokaitou` で `index.htm` の後に `another.htm` を 1 回取得し（文書あたり 1 リクエスト増、同じ間隔で待つ）、`【別紙】` の見出しを付けて `fullText` の末尾に連結する。別紙内の PDF も `attachedPdfs` に加える。別紙の取得に失敗したときは本文だけで続行し、warn ログを出す

### Changed

- `parseBunshoPage()` に第 4 引数 `appendices: BunshoAppendix[]` を追加（省略可、既定は空）。`extractBunshoAppendixUrls()` を新設
- fixture に `shotoku/250416` の `another.htm` と `shotoku/081102` の `index.htm` を追加し、`bunshokaitou-parser.test.ts` に 9 件追加（合計 **521 tests**）

### 再投入について

v0.10.2 以前に構築した DB の文書回答事例には表と別紙の本文が入っていません。`houki-nta-mcp --bulk-download-bunshokaitou --refresh` で再投入してください（`--refresh` なしでは、国税庁サイトが `304 Not Modified` を返す文書は再解析されません）。

## [0.10.2] - 2026-09-07

**patch リリース** — v0.10.1 の plugin 試用と所基通の再投入で見つかった 2 点の修正。ツール一覧・応答の形は変わりません。

### Fixed

- **`--refresh` が `--bulk-download` / `--bulk-download-all` に効いていなかった** — `--help` には「既存 DB を消去して再 DL」と書いてあるが、CLI が parse した `refresh` を `bulkDownloadTsutatsu()` の `forceReload` に渡していなかったため、通常の差分更新（`If-Modified-Since` + content_hash 比較）として動いていた。v0.10.1 の再投入手順で気づいた。`forceReload: args.refresh` を渡すように修正（`--refresh-stale --apply` の経路は従来どおり差分更新）
- `search_notes` の 0 件応答で、再検索の例文が固定（"役員退職" "役員給与"）だったのを、検索したキーワードに合わせた文（`"社宅" に語を続けて 3 文字以上にした形での再検索を推奨します`）に変更

### Changed

- `src/cli.test.ts` に `--refresh` → `forceReload` の経路のテスト 4 件を追加（`bulkDownloadTsutatsu` を mock、合計 **512 tests**）

## [0.10.1] - 2026-09-07

**Issue #17 / #18 対応リリース** — 2026-08-23 に報告された 2 件（どちらも cameltravel666-crypto さんの実測評価から）。ツール一覧は変わりません。応答に `search_notes` / `content_notes` / `images` が加わり、2 文字キーワードの検索結果と、画像を含む通達本文の内容が変わります。

### Fixed

- **[#18](https://github.com/shuji-bonji/houki-nta-mcp/issues/18) 2 文字キーワードの検索が空振りしても仕様起因か判別できなかった** — FTS5 の trigram tokenizer は 3 文字未満の語を索引しないため、「役員」「退職」のような 2 文字語は本文に 158 件あっても `hits: []` で、メッセージは通常の「該当なし」と同じだった。
  - `src/services/db-search.ts`: キーワードを語の長さで 3 種に分ける `analyzeKeyword()` を追加。3 文字以上の語だけを FTS5 の `MATCH` に渡し（`sanitizeFtsQuery` も同じ規則になった）、2 文字語は (a) 3 文字以上の語と一緒なら FTS ヒットを本文 / タイトルの `includes` で絞り込み（AND）、(b) 2 文字語だけなら `full_text LIKE ? OR title LIKE ?` で検索する（`%` `_` はエスケープ）。1 文字語は外す。LIKE 経路の snippet は JS の `makeLikeSnippet()` で作り、`rank` は固定 `-1`（score は低め）。`scoreReasons` に `short token search (LIKE, no FTS rank): 役員` / `short token filter (LIKE): 役員` が入る
  - 「消法」のように略称自体が 2 文字で trigram に乗らない場合は、`buildFtsQueryWithAbbreviation` が formal（消費税法）だけで検索する
  - `nta_search_tsutatsu` / `nta_search_qa` / `nta_search_tax_answer` / `nta_search_kaisei_tsutatsu` / `nta_search_jimu_unei` / `nta_search_bunshokaitou` の 6 ツール: 2 文字語 / 1 文字語を含むクエリでは応答（ヒットあり・0 件の両方）に `search_notes: string[]` を付け、どう扱ったかを文で示す（`describeSearchNotes()`）。3 文字以上の語だけなら付かない
  - `tools/list` の各 search ツールの `keyword` の description に「3 文字以上の語を推奨」を追記
- **[#17](https://github.com/shuji-bonji/houki-nta-mcp/issues/17) 通達本文中の算式画像が alt ごと欠落し、本文の途切れを検知できなかった** — 所基通 36-40 / 36-41 / 36-43（05/04.htm）などで算式が `<img alt="…" src="143.gif">` だけの `<p class="marginLeft1em">` に置かれており、テキストが空の段落として落ちていた。
  - `src/services/tsutatsu-parser.ts`: `replaceImagesWithPlaceholders()` を追加。clause 内の `<img>` を `[画像: alt]`（alt が無ければ `[画像: ファイル名]`）のテキストに置き換えてから段落を取り出すので、画像だけの段落も indent 2 の段落として残り、`fullText`（FTS5 の検索対象）にも入る。alt の HTML エンティティ（`&times;` `&divide;`）はデコードされる
  - `src/types/tsutatsu.ts`: `TsutatsuParagraph.images?: TsutatsuImage[]`（`{ alt, src }`、src は sourceUrl 基準の絶対 URL）を追加。bulk DL / live 取得の書き戻しの両方で `paragraphs_json` に保存される（`ClauseRow.paragraphs` の型にも追加）
  - `nta_get_tsutatsu`: `format: "json"` では画像を含む clause の応答直下に `content_notes: string[]` を付ける。Markdown では本文の後に `> 注意: 本文に画像が N 箇所含まれています（…）。算式の正確な内容は出典 URL の原ページで確認してください` の行を入れる（`describeImageNotes()`）
  - **v0.10.0 以前に構築した DB には反映されない**。`houki-nta-mcp --bulk-download-all --refresh` で通達を再投入する（`--refresh` なしでは `304 Not Modified` の節は再解析されない。200 で返る節は fullText が変わり content_hash も変わるので再投入される）

### Changed

- テスト 20 件追加（合計 **508 tests**）: `db-search.test.ts` に `analyzeKeyword` / `describeSearchNotes` / `makeLikeSnippet` と LIKE 補完の経路（trigram で 0 件になる前提の確認を含む）、`handlers.test.ts` に一時ファイル DB での `search_notes` の有無、`tsutatsu-parser-shotoku.test.ts` に fixture 04/01.htm（24-6 / 24-8 の算式画像）、`tsutatsu-parser.test.ts` に alt 無し画像と相対 URL の絶対化
- `sanitizeFtsQuery` の既存テスト 2 件を 3 文字以上の語に変更（「課税 売上」は 2 文字語なので MATCH 式に入らなくなったため）

## [0.10.0] - 2026-09-07

**MCP SDK v2 移行リリース** — houki-egov-mcp v0.4.0 / v0.5.3 と同じ構成に揃え、houki-hub family 全 server が SDK v2 / Node 22 / TypeScript 7 / Biome になった。ツール一覧・各ツールの正常応答は v0.9.5 から変わらない。変わるのは `tools/call` のエラー応答の形式（下記 Changed の 2 点目）。

### Changed

- **MCP SDK を v2 に移行** — `@modelcontextprotocol/sdk ^1.29` → `@modelcontextprotocol/server ^2.0.0`（2026-07-28 公開）。
  - サーバー本体を `src/server.ts` の `createServer()`（factory）に切り出し、bin エントリ `src/index.ts` は `serveStdio(createServer)` で起動する。`serveStdio` が stdio transport を所有し、protocol version の交渉を行う。stdin が閉じると exit 0
  - 低レベル `Server` を維持。`setRequestHandler` のキーは Zod スキーマからメソッド名文字列（`'tools/list'` / `'tools/call'`）に変更
  - `Tool` 型の import 元を `@modelcontextprotocol/server` に変更（`inputSchema` は JSON Schema のまま）
  - SIGINT / SIGTERM で `handle.close()` を呼び、transport とサーバーを閉じてから終了する
- **`tools/call` のエラー応答を houki-hub family error contract に統一** — v0.9.5 までは、ツール名不明と handler 例外を `{ "error": "<message>" }` だけで返し、handler が `LawServiceError` を返しても `isError` は付けていなかった。v0.10.0 からは次のとおり（houki-egov-mcp v0.5.3 と同じ）:
  - ツール名が `tools/list` にない → `UNKNOWN_TOOL`（`hint` に利用可能なツール名一覧、`next_actions: list_tools`）+ `isError: true`
  - 引数が `tools/list` の `inputSchema` に合わない → `INVALID_ARGUMENT` + `isError: true`。SDK v2 の `fromJsonSchema(tool.inputSchema)` で `tools/call` の前に検証し、handler は呼ばない。`detail.issues[]` に `{ path, message }`（例: `{ "path": "name", "message": "must be string" }`）、`tool` に対象ツール名
  - handler が例外を投げた → `INTERNAL_ERROR`（`retryable: true`、`detail.cause` に例外メッセージ、`tool` に対象ツール名）+ `isError: true`
  - handler が `LawServiceError` を返した → 本文はそのまま、`isError: true` を付ける
  - `src/errors.ts` の `LawErrorCode` に `UNKNOWN_TOOL` を追加、`detail.issues` を追加
- **Node.js の下限を 22 に引き上げ**（`engines.node >=22.0.0`。Node 20 は 2026-04-30 に EOL）。CI マトリクスは 22 / 24
- **TypeScript 7.0（tsgo）に更新** — `tsconfig.json` の変更なし。ビルドは従来どおり `tsc && chmod +x dist/index.js`
- **lint / フォーマットを ESLint + Prettier から Biome 2.5 に置き換え** — `eslint.config.js` / `.prettierrc` / `.prettierignore` を削除し `biome.json` を追加（houki-egov-mcp と同一設定）。フォーマット規則は従来の Prettier 設定と同一で、既存コードの再フォーマットは import 順の整列が中心
  - scripts: `lint` = `biome lint src`、`format` = `biome format --write src`、`format:check` = `biome format src`、`check` = `biome check --write src`。`typecheck` は削除（`build` の `tsc` が兼ねる）
  - Biome 指摘の修正: `handlers.ts` の `let section` / `let qa` / `let taxAnswer` に `ReturnType<...>` の型注釈（`noImplicitAnyLet`）、`health-store.test.ts` の `forEach` コールバックを値を返さない形に（`useIterableCallbackReturn`）、`tsutatsu-parser.ts` の `buildClauseFromFollowing` から未使用の `$` 引数を削除
- `@types/node` を `^24` に更新。`.claude-plugin/plugin.json` の `version` を同期

### Added

- **新規 `src/server.test.ts`**（8 ケース） — `@modelcontextprotocol/client` の `InMemoryTransport` で `createServer()` を in-process 起動し、initialize の name / version、`tools/list` の一覧と JSON Schema、`UNKNOWN_TOOL` / `INVALID_ARGUMENT`（型違反・必須欠落・enum 違反）/ `LawServiceError` / handler 例外（`INTERNAL_ERROR`）の各経路が `isError: true` になることを MCP 経由で検証。国税庁サイトにも SQLite にも触れない

### Removed

- devDependencies: `eslint` / `@eslint/js` / `typescript-eslint` / `eslint-config-prettier` / `prettier`

## [0.9.5] - 2026-07-14

🔌 **patch リリース** — Claude Code の **plugin manifest** (`.claude-plugin/plugin.json`) を追加。`/plugin` から houki-nta-mcp をワンステップでインストールできるようになった。機能・API に変更はない。

### Added

- **`.claude-plugin/plugin.json`** — Claude Code plugin manifest:
  - `mcpServers.houki-nta` に `npx -y @shuji-bonji/houki-nta-mcp@latest` を定義。ユーザーは `claude_desktop_config.json` / `.mcp.json` を手で編集せずに導入できる。
  - `name` / `description` / `author` / `homepage` / `repository` / `license` / `keywords` を記載。
  - plugin manifest の `version` は package.json と同期させる (以降のリリースでは両方を bump する)。

## [0.9.4] - 2026-05-15

🩹 **patch リリース** — 2026-05-11 の週次 Canary 失敗 ([run #25651043688](https://github.com/shuji-bonji/houki-nta-mcp/actions/runs/25651043688)) で発覚した国税庁サイトの URL 体系変更 (`sozoku` → `sozoku2`, `hojin` のアンダースコア区切り) に追従。加えて **Phase 5 Resilience Lv-3a (soft-404 自動検知) と Lv-3b (menu.htm を真の正典とした baseline drift 検知)** を実装し、次回 URL drift が発生しても (a) parser 失敗より手前で原因が明示され、(b) canary が落ちる**前に** menu.htm 突合で予兆検知できる二重防御に進化させた。

### Fixed

- **`tsutatsu-hojin` / `tsutatsu-sozoku` の canary URL を最新の生存パスに差し替え** ([src/services/health-check.ts](src/services/health-check.ts)):
  - `tsutatsu-hojin`: `/kihon/hojin/01/03.htm` → `/kihon/hojin/01/01_03.htm` (法基通は他通達と異なり `{章}/{章}_{節}.htm` のアンダースコア区切り)
  - `tsutatsu-sozoku`: `/kihon/sisan/sozoku/01.htm` → `/kihon/sisan/sozoku2/01.htm` (大改正で世代ディレクトリ移行、旧 `sozoku/` の本体は soft-404、`kaisei/` 階層のみ残存)
  - 旧 URL は HTTP 302 → `/error/404.htm` の soft-404 (2007 bytes / md5: `4460496d614e48b939834d4e45db57b6`) を返していた。
  - `--health-check --strict` が **9/9 OK** に回復し週次 CI が緑に戻った。

### Added

- **Phase 5 Resilience Lv-3a: soft-404 自動検知** ([src/services/nta-scraper.ts](src/services/nta-scraper.ts)):
  - `isNtaSoft404(finalUrl, requestedUrl)` を新規 export。`redirect: 'follow'` 後の `res.url` が `nta.go.jp/error/...` で着地し、かつ要求 URL と異なる場合に soft-404 と判定。
  - `fetchNtaPage` 内で `res.ok` 後 / parser 呼び出し前に検査し、検出時は `NtaFetchError(status=404, message='soft-404 (redirected to ...)')` を投げる (= `fetchNtaPage` 既存の「4xx は retry しない」永続エラー経路に乗せる)。
  - parser 失敗 (`通達本体 (div.imp-cnt-tsutatsu#bodyArea) が見つかりません`) より明確な error message が出るため、次回 URL drift 時の原因特定が即時化される。
- **Phase 5 Resilience Lv-3b: menu.htm を正典とした baseline drift 事前検知** ([src/services/menu-parser.ts](src/services/menu-parser.ts), [src/services/baseline-drift.ts](src/services/baseline-drift.ts)):
  - `parseTsutatsuMenu(html, sourceUrl)` で `/law/tsutatsu/menu.htm` をパースし、現存する通達 (本体 + 改正履歴) リンクを `MenuEntry[]` で抽出。
  - `detectBaselineDrift()` / `classifyDrift()` で `CANARY_TARGETS` の各 baseline URL が menu に存在するかを **taxKey 粒度** (節レベルではなく税目レベル) で突合。
  - 世代サフィックス (`{base}\d+` / `{base}_new` / `{base}_[a-z]+`) を持つ兄弟ディレクトリが menu に出現した場合は `generation-drift` として上申、消滅した場合は `missing` として上申。
  - 旧 `sisan/sozoku/01.htm` を渡すと `missing + newerGenerations=['sozoku2']` を返し、旧 `sisan/hyoka/01.htm` (実サイトでは HTML コメント内に死蔵) も `missing + newerGenerations=['hyoka_new']` を正しく返すことを動作確認済み。
- **CLI フラグ `--check-baseline-drift`** ([src/cli.ts](src/cli.ts)):
  - menu.htm を 1 回だけ fetch して全 baseline と突合する。
  - `--strict` 併用で drift があれば exit code 1 (CI 用)、未指定なら警告出力のみ。
  - `--check-baseline-drift --help` で使い方を確認可能。
- **`.github/workflows/canary.yml` に `baseline-drift` job 追加**:
  - 週次 cron で `--check-baseline-drift` を実行。`--strict` は付けない (generation-drift は warning 扱い、運用者判断で baseline 更新を促す位置付け)。

### Changed

- **`src/services/nta-scraper.ts`**: `isNtaSoft404` を新たに export (テスト容易性のため pure 関数として切り出し)。
- **`src/cli.ts`**: `--health-check` 系の help テキスト直下に `--check-baseline-drift` の help を追記。
- **README.md に Mermaid 図 2 つを追加**:
  - 「データフロー全体俯瞰」: 国税庁 HP (6 大コンテンツ) → bulk DL → SQLite cache → 14 MCP tool の DB-first / live fallback 二段構成を flowchart で図示
  - 「推奨運用ライフサイクル」: 月次 `bulk-download-everything` ↔ 週次 `health-check` / `check-baseline-drift` ↔ DB ↔ レスポンス freshness の循環関係を図示し、Lv-3a/3b 二重防御の位置付けを明示

### Compatibility

- 既存の MCP tool I/F は完全後方互換。新規 CLI フラグ追加のみで、tool 呼び出し側の変更は不要。
- `fetchNtaPage` の例外 message に `soft-404 (...)` が追加されるが、これは parser 層に到達する前に潰される (parser 失敗より手前)。`error: 'fetch: soft-404 ...'` という新規 error 文言が canary 結果に出るようになる。
- `--check-baseline-drift` は新規フラグなので、既存のスクリプトには影響しない。

### Migration (v0.9.3 → v0.9.4)

- npm の依存追加なし、DB スキーマ変更なし、tool API 変更なし。
- ユーザー側の作業は **`npm update @shuji-bonji/houki-nta-mcp`** のみ。
- 週次 CI を持っている場合、`baseline-drift` job が追加されるので Actions の job 一覧が 1 つ増える (failure は出さない方針)。

### 関連

- 草案: [draft-issues/houki-nta-mcp-issue-canary-url-drift.md](https://github.com/shuji-bonji/jp-houki-mcp/blob/main/draft-issues/houki-nta-mcp-issue-canary-url-drift.md) (今回の対応で消化、issue 起票はせず本リリースで完結)
- 設計: [docs/RESILIENCE.md §5.6 / §5.7](docs/RESILIENCE.md) (Lv-3a / Lv-3b の詳細)

## [0.9.3] - 2026-05-08

🩹 **patch リリース** — Issue #15 (freshness 共有化) 対応。`StalenessLevel` 型 / 閾値定数 / 純関数を **`@shuji-bonji/houki-abbreviations` v0.4.1** から import するように切替。挙動変更なし、family 全体で同じ閾値・判定ロジックが共有される。

### Changed

- **`src/services/freshness.ts`** が houki-abbreviations から `StalenessLevel` / `STALENESS_THRESHOLDS` / `judgeStaleness` / `computeDaysSince` を import する形に refactor。
  - 自前の `judgeStaleness()` / 内部 `computeDaysSince()` を削除し、houki-abbreviations の純関数を採用
  - `FRESH_DAYS` / `STALE_DAYS` 定数は **`STALENESS_THRESHOLDS.fresh_days` / `.stale_days` への alias として残置** (deprecated、後方互換のため)
  - DB アクセス層 (`summarizeFreshnessFromSection` / `summarizeFreshnessFromDocument`) と警告メッセージ生成 (`buildWarning`) は houki-nta-mcp 固有なので **本ファイルに残す**
- 既存の `StalenessLevel` / `judgeStaleness` / `STALENESS_THRESHOLDS` を **本モジュールから re-export** して、既存 import パスは維持。

### Dependencies

- **`@shuji-bonji/houki-abbreviations` を `^0.4.1` に更新** — Issue #15 対応の `src/freshness.ts` 同梱。

### Compatibility

- 完全後方互換。挙動・閾値は不変 (`fresh_days=7`, `stale_days=30` の慣行値)。
- 既存テストへの影響なし。

### 関連 GitHub Issue

- [Issue #15](https://github.com/shuji-bonji/houki-nta-mcp/issues/15): freshness ロジックを houki-hub family 共有パッケージに昇格 — **B 案 (型 + 閾値だけ houki-abbreviations に同梱) で v0.9.3 で完了**

## [0.9.2] - 2026-05-08

🩹 **patch リリース** — Issue #14 (smoketest #3) 対応の最終ピース。houki-abbreviations v0.4.0 で追加された通称 alias (`インボイス` → 消費税法 等) が houki-nta-mcp の検索でも実際に効くよう、`buildFtsQueryWithAbbreviation` の `source_mcp_hint` 許可リストを `houki-nta` に加えて `houki-egov` まで広げた。

### Fixed

- **Issue #14 — `nta_search_*` で「インボイス」等の通称が 0 件になる問題の最終解決**:
  - 旧来: `source_mcp_hint === 'houki-nta'` の entry のみ formal を OR 展開
  - v0.9.2: 許可リスト `{ 'houki-nta', 'houki-egov' }` に拡張
  - 効果: 「インボイス」→ 消費税法 entry (`source_mcp_hint='houki-egov'`) が hit → `("インボイス") OR ("消費税法")` で OR 展開 → 通達本文に頻出する「消費税法」経由で hit 件数が増える。Phase 6-1 の re-rank で「インボイス」自体を含む文書が score 上位に並ぶ。

### Dependencies

- **`@shuji-bonji/houki-abbreviations` を `^0.4.0` に更新** — Track 1 検索拡張 API + tax/administrative 領域の alias 拡充 (「インボイス」「ふるさと納税」「マイナ」「電帳」等の通称を主要法令エントリに追加) を取り込み。本 patch は houki-abbreviations v0.4.0 の変更と組合せて初めて完全動作する。

### Compatibility

- 既存テストは互換 (clause 検索の「消基通」展開はそのまま動作)。
- 法令名 (例: 「消費税法」自体を keyword に渡す) で検索すると、`abbr.formal === trimmed` チェックで展開スキップなので、無限再帰や二重展開は発生しない。
- `houki-court` / `houki-saiketsu` 管轄エントリは houki-nta-mcp の検索対象外なので展開しない (許可リスト外)。

### Migration (v0.9.1 → v0.9.2)

- npm の `@shuji-bonji/houki-abbreviations` が `^0.4.0` を要求するように更新される。
- ユーザーが「インボイス」「ふるさと納税」等の通称で検索すると、これまで 0 件だったクエリで実際にヒットが返るようになる。検索結果の数が増えるので、UI 側で「0 件想定」のテストがあれば見直し推奨。
- LLM (houki-research-skill) 側の処理ロジック変更は不要。

### 関連 GitHub Issue

- [Issue #14](https://github.com/shuji-bonji/houki-nta-mcp/issues/14): search 系全体で通称→正式名の synonym 展開 — **v0.9.2 で完全解決**

## [0.9.1] - 2026-05-08

🩹 **patch リリース** — スモークテスト (2026-05-08) で発見された `legal_status` 文言の不整合を修正。Issue #1 / #2 を同時解消。

### Fixed

- **Issue #1 — `nta_inspect_pdf_meta` の `legal_status` が docType 別になっていなかった問題**: `bunshokaitou` / `tax-answer` を渡しても通達文言 (「通達は行政内部文書…」) + `binds_tax_office: true` が返る挙動を修正。docType に応じた legal_status を返すように変更。
- **Issue #2 — `nta_search_bunshokaitou` / `nta_get_bunshokaitou` の `legal_status.note` から「文書回答事例」が抜けていた問題**: 旧来は `NTA_GENERAL_INFO_LEGAL_STATUS` (note: 「タックスアンサー・質疑応答事例は…」) を流用していたため、文書回答事例自体への言及がなかった。新設した `BUNSHOKAITOU_LEGAL_STATUS` で「文書回答事例は照会者・国税庁双方の合意に基づく個別事案回答…」と独立文言に変更。
- **`renderDocumentMarkdown` の footer 文言**: kind=`'文書回答事例'` のときに「通達・事務運営指針は…」と返していた箇所を文書回答事例固有の文言に修正。

### Added

- **`BUNSHOKAITOU_LEGAL_STATUS` 定数** を [`src/constants.ts`](src/constants.ts) に新設。文書回答事例の法的性質 (個別事案回答 / 一般法的拘束力なし) を明文化。
- **`LEGAL_STATUS_BY_DOCTYPE` 一元 map** を [`src/constants.ts`](src/constants.ts) に新設。`DocType` (`kaisei` / `jimu-unei` / `bunshokaitou` / `tax-answer` / `qa-jirei`) → `legal_status` の対応を 1 か所に集約し、ハンドラ側で `LEGAL_STATUS_BY_DOCTYPE[doc.docType]` を参照する形に切替。
- **`src/constants.test.ts`** 新設 (8 ケース): `LEGAL_STATUS_BY_DOCTYPE` の定義網羅性 + Issue #2 の回帰防止 (bunshokaitou の note にタックスアンサー文言が含まれていないこと、「文書回答事例」「個別事案」が含まれていること)。

### Changed

- **6 ハンドラの legal_status 出力**:
  - `handleNtaInspectPdfMeta`: `TSUTATSU_LEGAL_STATUS` 固定 → `LEGAL_STATUS_BY_DOCTYPE[doc.docType]` (5 docType を正しく出し分け)
  - `handleNtaSearchBunshokaitou` / `handleNtaGetBunshokaitou` (3 箇所): `NTA_GENERAL_INFO_LEGAL_STATUS` → `BUNSHOKAITOU_LEGAL_STATUS`
  - `tsutatsu` / `kaisei` / `jimu-unei` / `tax-answer` / `qa-jirei` 系ハンドラは挙動変更なし
- **`renderDocumentMarkdown`**: `kind='文書回答事例'` のとき footer を文書回答事例固有の文言に切替。`'改正通達'` / `'事務運営指針'` は据え置き。

### Compatibility

- 既存テスト 408 件は **すべて互換** (`tsutatsu` 系の `binds_tax_office: true` 期待は据え置きの `TSUTATSU_LEGAL_STATUS` で満たされる)。
- `NTA_GENERAL_INFO_LEGAL_STATUS` の note 文言自体は変更なし (タックスアンサー・質疑応答事例向けは元々正しい)。
- 公開 export `BUNSHOKAITOU_LEGAL_STATUS` / `LEGAL_STATUS_BY_DOCTYPE` を新たに追加 (既存 export は破壊しない)。

### Migration (v0.9.0 → v0.9.1)

クライアント (Skill / LLM) 側で `legal_status.note` 文字列を比較・解析している場合のみ影響する可能性があります。具体的には:

- `nta_inspect_pdf_meta(docType=bunshokaitou).legal_status.note` が「通達は行政内部文書…」だったのが「文書回答事例は照会者・国税庁双方の合意に基づく…」に変わる
- `nta_inspect_pdf_meta(docType=tax-answer).legal_status.note` が「通達は行政内部文書…」だったのが「タックスアンサー・質疑応答事例は…」に変わる
- `nta_inspect_pdf_meta(docType=qa-jirei).legal_status.note` も同上
- `nta_search_bunshokaitou(...).legal_status.note` が「タックスアンサー・質疑応答事例は…」だったのが「文書回答事例は照会者・国税庁双方の合意…」に変わる
- `nta_search_bunshokaitou(...).legal_status.binds_tax_office` は true → false **ではなく** 元から false (v0.9.0 でも false だった、note 文言だけが誤っていた)

note 文言を表示・伝達するだけのクライアントは影響なし。

## [0.9.0] - 2026-05-08

⚡ **Phase 6-2: bulk DL 差分更新** — `--bulk-download-everything` の所要時間を 50 分 → 5〜10 分に短縮するためのリリース。`If-Modified-Since` を使った conditional GET と `content_hash` バイパスの 2 段階で、サーバー側で「変更なし」と判定された頁はパース・DB 書き込みごとスキップする。

### Added

- **新規 [`docs/PHASE6-2-SPIKE.md`](docs/PHASE6-2-SPIKE.md)**: 国税庁 HP の `Last-Modified` / `ETag` 実態調査の結果まとめ。実利用 6 URL すべてで `Last-Modified` が返り、`If-Modified-Since` 一致で **304 Not Modified** が返ることを実機で確認。
- **新規 [`src/services/document-conditional-fetch.ts`](src/services/document-conditional-fetch.ts)**: 5 つの document 系 bulk-downloader (kaisei / jimu-unei / qa / tax-answer / bunshokaitou) で共有する conditional GET ヘルパー。
  - `loadDocumentConditionState()` — `(doc_type, source_url)` で既存 `last_modified` / `etag` / `content_hash` を読み出す
  - `buildConditionalFetchOptions()` — `fetchNtaPage` の options 組み立て
  - `updateDocumentFetchedAt()` / `updateDocumentMetaOnly()` — 304 / 200+同 hash の経路で使う UPDATE
  - `newDifferentialCounts()` — `notModified` / `contentSame` / `contentChanged` のカウンタ
- **`fetchNtaPage` に `ifModifiedSince` / `ifNoneMatch` オプション + 304 対応**: `If-Modified-Since` / `If-None-Match` ヘッダを付与して GET。サーバが 304 を返した場合 `result.notModified === true` + `result.html === ''` で帰る。`result.lastModified` / `result.etag` も追加して呼び出し側に伝播。
- **schema migration v3 → v4**: `section` / `document` テーブルに `last_modified TEXT` / `etag TEXT` カラムを追加。`ALTER TABLE ADD COLUMN` の **追加マイグレーション**で実装済 bulk DL データを保ったまま移行可能。
- **bulk-downloader の `forceReload?: boolean` オプション**: `true` で conditional GET をスキップし、毎回フル取得。既存 bulk DL データを完全再構築したいときに使う。default は `false`(差分更新を有効化)。
- **新規テスト**:
  - `document-conditional-fetch.test.ts` (15 ケース): SQL 動作 + null 値の扱い + counter
  - `nta-scraper.test.ts` の Phase 6-2 セクション (6 ケース): If-Modified-Since/If-None-Match ヘッダ生成、304 応答処理、Last-Modified/ETag ヘッダ抽出
  - `schema.test.ts` の Phase 6-2 セクション (3 ケース): カラム追加、v3 → v4 マイグレーション
- **`BulkDownloadResult` / `BulkKaiseiResult` / `BulkJimuUneiResult` / `BulkQaResult` / `BulkTaxAnswerResult` / `BulkBunshoResult` に `documentsNotModified` / `documentsContentSame` / `documentsContentChanged` (tsutatsu は `sectionsNotModified` 等) を追加**: 304/同 hash/変更 の内訳を返す。
- **進捗メッセージに `(304: N, 同内容: N, 更新: N)` 形式の内訳を表示**: bulk DL の効率を肉眼で確認できる。

### Changed

- **tsutatsu bulk-downloader (`bulk-downloader.ts`) を section 単位 differential upsert に refactor**: 旧来の wholesale `DELETE FROM clause WHERE tsutatsu_id=?` + `DELETE FROM section WHERE tsutatsu_id=?` を撤去し、section 単位で 3-way 分岐 (304 → fetched_at だけ更新 / 200+同 hash → メタだけ更新 / 200+異 hash → 該当 section の clauses だけ DELETE+INSERT)。`forceReload: true` 指定時のみ wholesale 経路に戻す。
- **5 document bulk-downloader (kaisei / jimu-unei / qa / tax-answer / bunshokaitou) を conditional GET 化**: 各 fetch 前に `loadDocumentConditionState` で既存メタを読み、`buildConditionalFetchOptions` で `If-Modified-Since` / `If-None-Match` を付ける。3-way 分岐は document-conditional-fetch ヘルパーが担当。
- **`upsert document` SQL の改修**: `last_modified` / `etag` カラムへの INSERT/UPDATE を全 5 downloader に追加。

### Performance

| 指標              | v0.8.0    | v0.9.0 (推定)                             |
| ----------------- | --------- | ----------------------------------------- |
| 全件 bulk DL 時間 | 50 分     | **5〜10 分** (304 比率次第)               |
| HTTP リクエスト数 | 2,710 GET | 2,710 GET (うち 90%+ が 304 で軽量)       |
| parse 処理        | 2,710 回  | 200〜500 回 (変更分のみ)                  |
| DB write          | 2,710 回  | 50〜200 回 (実変更分のみ)                 |
| 国税庁への負荷    | 高        | 中 (GET 数は不変だが、ペイロード送信は減) |

### Migration (v0.8.0 → v0.9.0)

- **既存 bulk DL データは保持されます**。schema v3 → v4 のマイグレーションは `ALTER TABLE ADD COLUMN` で行うため、再 bulk DL 不要。
- **初回のみ `last_modified` / `etag` が NULL のため 304 は返らない**。1 回 200 で取得すれば次回から 304 が効く。
- **`bulkDownloadTsutatsu` の挙動変化**: 旧来は冪等的に「全消去 → 全挿入」していたため、同じ `tsutatsu_id` の clauses が一旦消えていた。v0.9.0 では section 単位 differential upsert になり、変更がない section の clauses は触らない。**強制的にフル再構築したい場合は `forceReload: true` を渡してください**。
- **CLI フラグ**: `houki-nta-mcp --bulk-download-*` は既定で差分更新になる。フル再構築は将来 `--force-reload` フラグを追加予定 (v0.9.x)。

## [0.8.0] - 2026-05-08

🚀 **Phase 6-1 (search relevance ranking)** + **family-compatible error contract** + **Phase 6 計画書** を同梱したマイルストーンリリース。

### ✨ Phase 6-1: search relevance ranking 精度向上

`nta_search_*` 全 6 ツールが正規化された `score` (0.0〜1.5) と `scoreReasons` を返すようになりました。LLM はヒットの確からしさを定量的に判断でき、複数 search 結果を横断的に並べ替え可能です。

#### Added

- **新規 [`src/services/relevance-scoring.ts`](src/services/relevance-scoring.ts)**: 純関数として `computeRelevance()` / `extractClauseNumberFromQuery()` / `rankToBaseScore()` / `sortByScoreDesc()` を提供。
  - **clause 番号 boost** — クエリに `5-1-9` `1-4-13の2` 等の clause 番号が含まれヒットの `clauseNumber` と完全一致する場合に +0.5 加点。全角ハイフン・全角数字も正規化して比較。
  - **doc_type 重み付け** — 法的拘束力の階層に基づく重み (通達 1.0 / 改正通達 0.95 / 文書回答事例 0.9 / 事務運営指針 0.85 / Q&A 0.7 / タックスアンサー 0.6)。
  - **rank → 0〜1 正規化** — FTS5 BM25 rank を `1 / (1 + 10 / max(|rank|, ε))` で 0〜1 に変換。
- **略称展開 (abbreviation expansion)** — キーワード全体が houki-nta 管轄の略称 (例: `消基通`) に該当する場合、`formal_name` (`消費税法基本通達`) を OR で展開。`source_mcp_hint !== 'houki-nta'` の場合は誤爆防止のため展開しない。`enableAbbreviationExpansion: false` で opt-out 可能。
- **`SearchHit` 型の拡張** — `ClauseSearchHit` / `DocumentSearchHit` に optional `score?: number` / `scoreReasons?: string[]` を追加。既存利用者は破壊されない。
- **テスト** — `src/services/relevance-scoring.test.ts` (16 ケース) + `src/services/db-search.test.ts` に Phase 6-1 用 5 ケース追加 (clause boost / abbreviation expansion / score 降順 / opt-out 等)。

#### Changed

- **`searchClauseFts` / `searchDocumentFts`** — FTS5 から要求 limit の 3 倍 (上限 150) を取得し、JS で score 計算 → 降順ソート → 要求 limit 件に絞る方式に変更。SQL レイヤーは触らず、relevance-scoring を後付けする設計。
- **`sanitizeFtsQuery()`** — 内部実装を `buildSanitizedPhrase()` + 新規 `buildFtsQueryWithAbbreviation()` に分割。後者が略称展開を担当する。後方互換: `sanitizeFtsQuery()` の挙動と公開 API は不変。
- **6 search ハンドラ** (`nta_search_tsutatsu` / `nta_search_kaisei_tsutatsu` / `nta_search_jimu_unei` / `nta_search_bunshokaitou` / `nta_search_qa` / `nta_search_tax_answer`) — 戻り値の `hits[]` / `results[]` に `score` と `scoreReasons` を含めて返すように。

### ✨ family-compatible error contract 対応

houki-hub MCP family 共通のエラー語彙 ([houki-research-skill / docs/ERROR-CODES.md](https://github.com/shuji-bonji/houki-research-skill/blob/main/docs/ERROR-CODES.md)) に準拠する独自実装を追加。共通パッケージ依存は持たず、`code` 文字列の語彙のみを揃える。

#### Added

- **新規 [`src/errors.ts`](src/errors.ts)**: `LawErrorCode` / `LawServiceError` / `makeError` / `NEXT_ACTIONS`
  プリセットを houki-egov-mcp の `src/errors.ts` をリファレンスに独自実装。
  `houki-abbreviations` 等の共通パッケージへの依存なし。
- **新規 README セクション「エラー応答 (houki-hub family contract)」**: family contract と
  ERROR-CODES.md / ERROR-HANDLING.md へのリンク、応答例を明記。

#### Changed

- `src/tools/handlers.ts` の全 23 箇所のエラー戻り値を `makeError(code, message, options)` 経由
  に統一。家族共通コード (`INVALID_ARGUMENT` / `OUT_OF_SCOPE` / `TSUTATSU_NOT_FOUND` /
  `ARTICLE_NOT_FOUND` / `ABBREVIATION_NOT_FOUND` / `DOC_NOT_FOUND` / `SOURCE_API_ERROR` /
  `INTERNAL_ERROR`) を割り当て。
- 外部ソース由来エラー (`NtaFetchError` catch) は `retryable: true` + `next_actions: [retryLater]`
  - `detail.status` 付きで返すように。LLM が retry 判断しやすくなる。
- 略称解決の管轄違い (`source_mcp_hint` 設定済) は `OUT_OF_SCOPE` + `delegateTo` next_action
  で返す。Skill 層からの自動ルーティングが可能に。
- DB 未投入系エラーは `bulkDownload` next_action 付きで返す。

#### Compatibility

- `error` フィールドは従来通り人間可読メッセージを保持。新規 `code` フィールドは追加情報として並走。
- **breaking**: 外部 API のステータスコードはエラー応答のトップレベル `status` から
  `detail.status` に移動（family contract 準拠）。同様に `url` も `detail.url` に移動可能。
  既存トップレベル `url` は houki-nta-mcp 固有のままサポート継続（後方互換）。
- 既存テストの `r.error.toContain('...')` 形式は全件パス。`r.status` を直接検査していた
  1 テストを `r.detail?.status` に追従修正済み。

### 🗺️ Phase 6 計画書 (v1.0.0 への道)

[`docs/PHASE6.md`](docs/PHASE6.md) として策定。新機能の大幅追加ではなく、**運用品質と発信の底上げ** を主軸に v1.0.0 安定リリースを目指す。

サブフェーズ構成:

- **6-1 (v0.8.0)**: search relevance ranking 精度向上 (clause 番号 boost / doc_type 重み付け / 略称展開 / score 応答) ✅ 本リリースで完了
- **6-2 (v0.9.0)**: bulk DL 差分更新 (HEAD `Last-Modified` バイパス + `content_hash` バイパスで 50 分 → 5〜10 分目標)
- **6-3 (リリース番号なし)**: houki-hub-doc サイト構築 + llms.txt 公開

完了基準は PHASE6.md §7「v1.0.0 リリース判定基準」を参照。スコープ外は同 §8。

### Migration (v0.7.x → v0.8.0)

- **検索結果の構造変化**: `nta_search_*` の戻り値の `hits[]` / `results[]` に `score` と `scoreReasons` が新規追加。既存フィールドは不変なので、JSON.parse して既存フィールドだけ参照しているクライアントは破壊されない。
- **検索結果の順序変化**: BM25 rank 順から `score` 降順に変わる。具体的には clause 番号完全一致や doc_type が高い hit が上位に来やすくなる。意図的に旧順序が必要な場合は `enableAbbreviationExpansion: false` を渡したうえで score を無視できる (が推奨されない)。
- **`code` の語彙変化**: クライアント側で `code` 文字列を比較しているコードは family 共通語彙への追従が必要。詳細は houki-research-skill の `docs/ERROR-CODES.md` を参照。

## [0.7.3] - 2026-05-07

📚 **ドキュメント patch** — v0.7.2 リリース後に houki-egov-mcp + pdf-reader-mcp と
併用したいユーザー向けの統合利用ガイドを追記。コードや MCP の挙動には変更なし。

### Added

- **新規 [`docs/HOUKI-FAMILY-INTEGRATION.md`](docs/HOUKI-FAMILY-INTEGRATION.md)**:
  houki-egov-mcp + pdf-reader-mcp + houki-abbreviations と併用するときの
  **install → Claude Desktop / Claude Code 設定 → 実例 4 ユースケース** を一から
  順に書き下ろした統合利用ガイド (~ 380 行)。各ユースケースに sequenceDiagram
  付きで MCP 呼び出し順を可視化。トラブルシューティング 5 件と業法独占への
  配慮セクションも収録。

### Changed

- **README.md**: 統合ガイドへの誘導を 3 箇所に追加 (冒頭の概要直下 / ドキュメント
  セクション最上段 / family セクション末尾)。
- **README.md**: ドキュメントセクションに `docs/PHASE4-PDF.md` と
  `docs/PHASE4-PDF-FIXTURES.md` へのリンクを追加。

## [0.7.2] - 2026-05-06

🤝 **Phase 4-3 後の self-feedback** — `pdf-reader-mcp@0.3.0` で `extract_tables`
が利用可能になったのを機に、houki-nta-mcp 側の `reader_hints` を kind 別に
仕立て直し、新旧対照表 / 別紙・別表は `extract_tables` を最優先で推奨する形に
変更。あわせて Phase 4-3 で表面化した小さな取りこぼしを 4 件まとめて解消。

### Added

- **kind 別 `reader_hints.examples` (主軸 / Phase 4-3 self-feedback A2)**:
  `nta_inspect_pdf_meta` のレスポンスで、含まれる kind ごとに 1 件ずつ
  `pdf-reader-mcp` 呼び出し例を生成する。
  - `comparison` (新旧対照表) と `attachment` (別紙・別表・様式) は
    **`pdf-reader-mcp@0.3.0+` の `extract_tables`** を最優先で推奨し、
    新旧対照表の改正後 / 改正前を表構造のまま分離抽出する流れに誘導。
  - `qa-pdf` / `related` / `notice` / `unknown` は従来通り `read_text`。
  - `reader_hints.primary_action` を kind 別の最頻 tool（`extract_tables` or
    `read_text`）に応じて動的に切替。`min_pdf_reader_version: '0.3.0'` も併記。
- **`buildReaderHintExamples()` ヘルパ**: `src/services/pdf-meta.ts` に追加。
  `renderAttachedPdfsMarkdown` の Markdown 呼び出し例ブロックも kind 別の
  複数行構成に置き換え。
- **`fillMissingKinds()` ヘルパ (A1: kind 動的補完)**: v0.6.0 期に
  `attached_pdfs_json` の `kind` 抜きで投入された DB レコードでも、応答時に
  タイトルから `extractPdfKind` で動的補完されるようにした。bulk DL 再投入なしで
  kind 別 `reader_hints` が機能する。

### Fixed

- **`extractPdfKind` の表記ゆれ対応 (A3)**: 国税庁 kaisei `/shohi/kaisei/pdf/b0025003-111.pdf`
  のように **「新旧対**応**表」** という表記が使われる PDF が `comparison` ではなく
  `related` (タイトル先頭の「【参考】」が `参考` パターンに当たるため) と誤分類
  されていた問題を修正。`comparison` パターンを `/新旧対(照|応)表|対比表/` に拡張し、
  「新旧対応表」「新旧対照表」「対比表」のいずれにもマッチするようにした。

### Changed

- **README (A4)**: 「投入済みかどうかを素早く確認する」セクションを追加し、
  `sqlite3` ワンライナー + `doc_type` ↔ bulk DL コマンドの対応表を整理。
  bunshokaitou / qa-jirei は taxonomy / topic で範囲を絞ることを推奨する導線を追加。
- **README**: `nta_inspect_pdf_meta` の説明を「kind 別 / extract_tables 推奨」に更新。
  pdf-reader-mcp 連携の節で v0.7.2 + pdf-reader-mcp v0.3.0 の組み合わせ動作を明示。
- **`src/index.ts`**: 起動ログに Phase 4 self-feedback フェーズを追記。

### Tests

- `src/services/pdf-meta.test.ts`: `「新旧対応表」` の comparison 分類テスト、
  `buildReaderHintExamples` の単体テスト、`fillMissingKinds` の単体テストを追加。
- `src/tools/handlers.test.ts`: `nta_inspect_pdf_meta` のテストを v0.7.2 仕様に
  更新（kind 別 examples の 2 件構成、`primary_action: 'extract_tables'`、
  `min_pdf_reader_version: '0.3.0'`）+ kind 動的補完テストを追加。

## [0.7.1] - 2026-05-06

🔍 **Phase 4-2 PDF メタ二の波** — Phase 4-1 で構造化した kind 分類を、
検索フィルタと専用 tool 経由で活用できるようにした。「PDF が付く重要文書だけ」
「PDF メタだけ軽量に」という新しいアクセスパターンが追加される。

### Added (v0.7.1 の柱)

#### `hasPdf` 検索フィルタ (Phase 4-2 #6)

- **`src/services/db-search.ts`**: `SearchDocumentOptions.hasPdf?: boolean` を追加。
  - `true`: `attached_pdfs_json` が `'[]'` / NULL / 空文字以外 = PDF 1 件以上の文書だけ
  - `false`: PDF を持たない文書だけ
  - `undefined`: フィルタしない（既定）
- **`src/tools/handlers.ts`**: 5 つの search ハンドラ
  （`nta_search_kaisei_tsutatsu` / `nta_search_jimu_unei` / `nta_search_bunshokaitou`
  / `nta_search_tax_answer` / `nta_search_qa`）に `hasPdf` 引数を追加。
- **`src/tools/definitions.ts`**: 同じく 5 ハンドラの inputSchema に `hasPdf: boolean` を追加。
- **`src/types/index.ts`**: 5 つの SearchArgs 型に `hasPdf?: boolean` を追加。
- DB スキーマ変更なし。FTS5 インデックスにも触らない（WHERE 句で後段絞り込み）。

#### `nta_inspect_pdf_meta` 新規 tool (Phase 4-2 #7)

- 添付 PDF メタ一覧 + `pdf-reader-mcp` 呼び出し例だけを返す軽量 API。本文を含まないので軽い。
- 入力: `docType` (`kaisei` / `jimu-unei` / `bunshokaitou` / `tax-answer`) + `docId`
- 出力: `attachedPdfs` (kind 優先度ソート済) + `reader_hints.examples` (`read_text` 呼び出し例)
- 質疑応答事例 (qa-jirei) は PDF を持たないため対象外（enum で制限）。
- 14 ツール体制に拡張（v0.7.0 までの 13 ツール → 14 ツール）。

#### Phase 4-3 への橋渡し (#8)

- **`docs/PHASE4-PDF-FIXTURES.md`** 新設: 6 kind 別の代表 PDF カタログ。`pdf-reader-mcp` 実機テスト
  （Phase 4-3）の投入サンプルおよび `extractPdfKind` の精度検証用。

#### CI 改善 (bonus)

- **`.github/workflows/publish.yml`**: stable リリース時に `npm dist-tag add ... next` を自動実行する step を追加。
  v0.4.0 / v0.6.0 / v0.7.0 で 3 回繰り返した「next タグの揃え忘れ」を恒久対策。
  OIDC セッションを publish 直後にそのまま流用するので E401 を回避できる。

### Tests

- 既存 357 → **+10** (db-search の hasPdf 4 + handlers nta_inspect_pdf_meta 2)

### 関連ドキュメント

- [docs/PHASE4-PDF.md](docs/PHASE4-PDF.md) — Phase 4 全体ロードマップ
- [docs/PHASE4-PDF-FIXTURES.md](docs/PHASE4-PDF-FIXTURES.md) — 6 kind 別の代表 PDF カタログ
- 残: Phase 4-3 (`pdf-reader-mcp` 実機テスト + 取得不可パターン issue 化) は別セッション

## [0.7.0] - 2026-05-06

📑 **Phase 4-1 PDF kind classification 完了** — 添付 PDF をタイトルから 6 種別
（新旧対照表 / 別紙・別表 / Q&A / 参考資料 / 通知・連絡 / その他）に自動分類し、
LLM が「どの PDF を最優先で読むべきか」を構造化メタデータで判断できるようにした。
PDF 本文取得は引き続き [pdf-reader-mcp](https://www.npmjs.com/package/@shuji-bonji/pdf-reader-mcp) に完全委譲（責務分離）。

### Added (v0.7.0 の柱)

#### kind 推定エンジン (Phase 4-1-1, 既存 commit `aa117e0`)

- **`src/services/pdf-meta.ts`**: `extractPdfKind(title): PdfKind` を新設。
  - 6 種別の優先順正規表現 (`comparison` → `qa-pdf` → `attachment` → `notice` → `related`)
  - 全角・半角ゆらぎに強い積極的正規化（全角英字 / `＆` / 空白除去）
  - `PDF_KIND_EMOJI` / `PDF_KIND_LABEL` / `ALL_PDF_KINDS` を併せてエクスポート
- 45 ケースの分類テストで主要パターンをカバー

#### bulk-downloader 統合 (Phase 4-1-3)

- **`src/types/document.ts`**: `AttachedPdf.kind?: PdfKind` を optional 追加。
  v0.6.0 までに bulk DL されたレコード（`attached_pdfs_json` に kind を持たない）も
  そのまま読み込み可能（後方互換）。
- **`src/services/kaisei-parser.ts` / `jimu-unei-parser.ts` / `bunshokaitou-parser.ts`**:
  `extractAttachedPdfs()` 内で `extractPdfKind(title)` を呼ぶよう更新。これらの parser を
  使う bulk-downloader は自動的に kind 付きで保存される。
- **`src/services/tax-answer-bulk-downloader.ts`**: 内部の `extractPdfs()` でも同様に kind を付与。
- DB スキーマ変更なし（`attached_pdfs_json` JSON 文字列に kind を含める形）。マイグレーション不要。

#### Markdown 出力 (Phase 4-1-4)

- **`src/services/pdf-meta.ts`**: `renderAttachedPdfsMarkdown(pdfs)` ヘルパを新設。
  - 添付 PDF を kind 優先度（`comparison` → `attachment` → `qa-pdf` → `related` → `notice` → `unknown`）
    で安定ソートして描画
  - `種別 / タイトル / サイズ / URL` の 4 列表で kind 絵文字（🔄📎❓📚📢📄）と日本語ラベルを表示
  - 末尾に `### pdf-reader-mcp 呼び出し例` JSON ブロックを出し、最優先 PDF を `read_text`
    呼び出しの形で例示
- **`src/tools/handlers.ts`**: `renderKaiseiMarkdown` / `renderDocumentMarkdown`
  （改正通達 / 事務運営指針 / 文書回答事例）を新ヘルパに差し替え。

### Tests

- 既存: 348 → **357** (+9: parser kind 検証 2 + renderAttachedPdfsMarkdown 7)
- すべて DB スキーマ変更なしで通過

### 関連ドキュメント

- [docs/PHASE4-PDF.md](docs/PHASE4-PDF.md) — Phase 4 全体ロードマップ
- 残: Phase 4-2 (`has_pdf` フィルタ + `nta_inspect_pdf_meta` 新 tool) は v0.7.x で別波

## [0.6.0] - 2026-05-04

🛡️ **Phase 5 Resilience 完了** — スクレイピング主体の MCP が抱える「HP 構造変更で
静かに壊れる」リスクに対し、検知・可視化を本格実装。これで運用フェーズに耐える品質に。

### Added (v0.6.0 の柱)

#### 検知層 (active)

- **`services/health-store.ts`**: bulk DL 履歴を `~/.cache/houki-nta-mcp/baseline-{doc_type}.json`
  へ永続化（直近 12 件ローテーション）。9 種別（document テーブル 5 + 基本通達 4 = 4 通達分離）。
- **`services/health-thresholds.ts`**: 二重 threshold（`MIN_ABS` 種別別 + `MIN_RATE: 1%`）
  - count drift（baseline 中央値から ±20%）+ 構造変質（updatedDocs > 50%）
- **`services/bulk-aggregation.ts`**: bulk DL 前後の snapshot 差分から 4 パターン集計
  - `newDocs` / `updatedDocs` / `orphanedDocs` / `movedDocs` を計測
- **`services/db-snapshot.ts`**: document テーブル + clause テーブル両対応の snapshot ヘルパ
- 各 bulk-downloader に集計を統合（qa / tax-answer / jimu-unei / bunshokaitou / tsutatsu × 4）
- kaisei は CLI ラッパー (`runBulkDownloadKaisei`) で 4 通達分を 1 record として記録

#### 可視化層 (passive)

- **`services/freshness.ts`**: レスポンスに `freshness` フィールドを付与
  - `staleness`: `fresh` (< 1 週間) / `stale` (< 1 ヶ月) / `outdated` (> 1 ヶ月)
  - `oldest_fetched_at` / `newest_fetched_at` / `days_since_oldest`
  - `outdated` 時は `warning` で再 bulk DL を案内
- 6 つの `nta_search_*` ハンドラに統合（DB 1 行読むだけで < 1ms）

#### CLI / CI

- **`--health-check`** CLI: 9 種別（4 通達 + 5 document type）の代表 URL を canary fetch + parse 検証
- **`--strict`** フラグ: fail があれば exit code 1（CI 用）
- **`.github/workflows/canary.yml`** に `health-check` ジョブを追加（週次自動）

### Changed

- README に運用フロー（月次 bulk DL + 週次 canary）の cron 設定例を追加
- BaselineDocType を 9 種類に拡張（基本通達は通達ごとに分離: HP 構造変更が通達単位で起きるため）

### Documentation

- **`docs/RESILIENCE.md`** (新規): 5 層フレームワーク（検知 / 可視化 / 通知 / 回復 / 代替源）と
  v0.6.0 / v0.7+ のスコープ線引き

### Notes

- **partial run（taxonomy 絞り込み等）は baseline 永続化しない**: median 比較の意味が薄れるため
- 通知層（GitHub Issues 自動作成 / Slack webhook）は v0.7+ で対応
- 回復層（selector fallback / LLM-assisted parser）は v0.7+ で対応
- 代替源層（e-Gov 法令 API との突合）は v0.8+ で対応

### Verified

- build / lint / format:check 全パス
- 既存テスト 298 → 350+ 件（新規追加: health-store / thresholds / bulk-aggregation / db-snapshot）

## [0.5.0] - 2026-05-04

🎉 **Phase 3c 正式完了** — タックスアンサー / 質疑応答事例の bulk DL + FTS5 検索を本実装。
これで `nta_search_*` 系の未実装スタブがすべて解消し、**6 大コンテンツ**（基本通達 / 改正通達 /
事務運営指針 / 文書回答事例 / タックスアンサー / 質疑応答事例）すべてが FTS5 検索可能に。

### Added (v0.5.0 仕上げ)

- 実走確認: 全件 bulk DL のベンチマークを取得（fail rate 0% / 計 2,710 件 / 51 分）
  - qa-jirei: 1,841 件（9 税目、35 分）
  - tax-answer: 744 件（14 分）
  - kaisei: 125 件（4 通達分、2.3 分）
  - bunshokaitou: 152 件（既存）/ jimu-unei: 32 件（既存）
- 全件 1.13 sec/doc で安定動作。HP 構造変更検知の **baseline** として記録。

### Changed

- **`tools/definitions.ts`** の description から「Phase 0 ではスタブ」表記を削除し、
  各 search 系ツールの description を本実装の内容（FTS5 全文検索 + 事前 bulk DL 必要）に更新:
  - `nta_search_tsutatsu`: 4 通達（消基通・所基通・法基通・相基通）を明示
  - `nta_get_tsutatsu`: DB lookup → live fallback の挙動を明示
  - `nta_search_qa`: 9 税目を明示
  - `nta_search_tax_answer`: 約 750 件である旨を明示
- ファイルヘッダコメントも 6 大コンテンツ前提に書き換え。

### Notes

- v0.5.0-alpha.1 で publish した実装と機能差分は description のみ（実装ロジックに変更なし）。
- 次フェーズ予定: **Phase 4 (PDF コンテンツ活用 / pdf-reader-mcp 連携深化)** →
  **resilience 設計 (HP 構造変更検知・通知・回復)** → 他 family MCP への横展開。

## [0.5.0-alpha.1] - 2026-05-03

**Phase 3c 第 1 段** — タックスアンサー / 質疑応答事例の bulk DL + FTS5 検索を本実装。
これで `nta_search_*` 系の未実装スタブがすべて解消し、6 大コンテンツ（通達 / 改正通達 /
事務運営指針 / 文書回答事例 / タックスアンサー / 質疑応答事例）すべてが検索可能に。

### Added (Phase 3c)

- **`services/tax-answer-bulk-downloader.ts`**: タックスアンサー bulk DL
  - 索引 `/taxes/shiraberu/taxanswer/code/` から 850+ 件の個別 URL を抽出
  - 既存 `parseTaxAnswer` parser を流用、`document` テーブル (doc_type='tax-answer') へ投入
  - `--tax-answer-taxonomy=shotoku,shohi` で税目絞り込み可
- **`services/qa-bulk-downloader.ts`**: 質疑応答事例 bulk DL
  - 9 税目分の索引 `/law/shitsugi/{topic}/01.htm` から個別 URL を抽出（計 2000+ 件）
  - 既存 `parseQaJirei` parser を流用、`document` テーブル (doc_type='qa-jirei') へ投入
  - `--qa-topic=shohi,shotoku` で税目絞り込み可
  - doc_id は `'shohi/02/19'` 形式（`{topic}/{category}/{id}`）
- **CLI フラグ追加**:
  - `--bulk-download-tax-answer` / `--tax-answer-taxonomy=<csv>`
  - `--bulk-download-qa` / `--qa-topic=<csv>`
- **`--bulk-download-everything` を 6 種別対応に拡張**:
  - 旧: 4 種別（通達 / 改正 / 事務運営 / 文書回答）
  - 新: 6 種別（+ タックスアンサー / 質疑応答事例）
  - 全件投入で約 1.5〜2 時間（絞り込み推奨）

### Changed

- **`handleNtaSearchTaxAnswer` / `handleNtaSearchQa` を本実装**:
  - 旧: NOT_IMPLEMENTED スタブ
  - 新: FTS5 検索（doc_type で絞り込み） + 空 DB 時 hint 返却
- **`DocType` 型を 5 種類に拡張**: `'kaisei' | 'jimu-unei' | 'bunshokaitou' | 'tax-answer' | 'qa-jirei'`
- **CHANGELOG / README**: Phase 3c 反映、6 大コンテンツ統合

### Verified

- タックスアンサー索引パース: 850+ 件抽出 ✓
- QA 税目別索引パース: 消費税 272 件 / 所得税 261 件 ✓
- handler テスト: search_tax_answer / search_qa の空 DB ハンドリング更新

### Notes

- 全件投入は約 2 時間。実用上は **`--tax-answer-taxonomy=shohi,shotoku --qa-topic=shohi,shotoku`**
  のように税目絞り込みで運用するのが現実的
- 既存 `nta_get_tax_answer` / `nta_get_qa` はライブ取得経路として維持（互換性保持）
- 法的位置付けはタックスアンサー・質疑応答事例ともに参考解説資料、税務署員にも法的拘束力なし

### Phase 3c 残作業

- v0.5.0 正式リリース: bulk DL 実走確認 + README 更新
- v0.5.x: タックスアンサー / 質疑応答事例の DB lookup 経路を `nta_get_*` にも追加

## [0.4.0] - 2026-05-03

🎉 **Phase 3b 正式完了** — 通達本体（4 種）+ 改正通達 + 事務運営指針 + 文書回答事例 の
**4 大コンテンツがすべて bulk DL + FTS5 検索可能** に。13 ツール構成で士業ユースケースの
実用性が大幅に向上した。

### Added (v0.4.0 仕上げ)

- **`--bulk-download-everything` CLI フラグ**: 4 種別すべてを順次 bulk DL する統合フラグ
  - 通達本体 → 改正通達 → 事務運営指針 → 文書回答事例 を 1 コマンドで実行
  - fail-soft（各種別が失敗しても次に進む）
  - `--bunsho-taxonomy=shotoku,hojin` で文書回答事例の税目絞り込み可

### Phase 3b の振り返り（v0.4.0-alpha.1 〜 v0.4.0）

| バージョン     | 追加対象     | 主要発見・実装                                                                   |
| -------------- | ------------ | -------------------------------------------------------------------------------- |
| v0.4.0-alpha.1 | 改正通達     | document テーブル + 共通スキーマ、元号→ISO日付変換、添付 PDF サイズ抽出          |
| v0.4.0-alpha.2 | 事務運営指針 | URL フォルダから発出日推定、kaisei 系を索引から自動除外、共通 Markdown レンダラ  |
| v0.4.0-alpha.3 | 文書回答事例 | 3 階層索引パース、本庁系 + 国税局系 2 系統 URL 統一、12 国税局・事務所マッピング |
| **v0.4.0**     | 統合         | `--bulk-download-everything` で 4 種別一括                                       |

### Verified (4 種別の実走確認)

| コンテンツ                             | 件数             | 投入時間                   | DB テーブル             |
| -------------------------------------- | ---------------- | -------------------------- | ----------------------- |
| 通達本体 (消基通/所基通/法基通/相基通) | 約 2800 clauses  | 計 10-15 分                | clause + clause_fts     |
| 改正通達                               | 約 100 docs      | 約 5-10 分                 | document + document_fts |
| 事務運営指針                           | 32 docs          | 約 1 分                    | document + document_fts |
| 文書回答事例                           | 数百〜2000+ docs | 約 30 分超（絞り込み推奨） | document + document_fts |

### Tool 一覧（v0.4.0 確定版）

通達系（FTS5 検索 + DB 取得）:

- `nta_search_tsutatsu` / `nta_get_tsutatsu` — 4 通達横断
- `nta_search_kaisei_tsutatsu` / `nta_get_kaisei_tsutatsu` — 改正通達
- `nta_search_jimu_unei` / `nta_get_jimu_unei` — 事務運営指針
- `nta_search_bunshokaitou` / `nta_get_bunshokaitou` — 文書回答事例

タックスアンサー / 質疑応答事例（ライブ取得）:

- `nta_get_tax_answer`
- `nta_get_qa`

ユーティリティ:

- `resolve_abbreviation` — 略称解決（houki-abbreviations 経由）

合計 13 ツール（うち未実装スタブ: `nta_search_tax_answer` / `nta_search_qa` は v0.5.x で対応予定）。

### Migration Notes (v0.3.x → v0.4.0)

**DB schema v2 → v3** で `document` テーブルが追加された。既存の v0.3.x で投入した
DB は v0.4.0 起動時に自動マイグレーション (DROP & CREATE) されるため、通達本体を
再投入する必要がある:

```bash
# 推奨: 4 種別を一括投入
houki-nta-mcp --bulk-download-everything

# または個別に
houki-nta-mcp --bulk-download-all       # 通達本体（必須）
houki-nta-mcp --bulk-download-kaisei    # 改正通達
houki-nta-mcp --bulk-download-jimu-unei # 事務運営指針
houki-nta-mcp --bulk-download-bunshokaitou --bunsho-taxonomy=shotoku  # 文書回答事例（時間短縮）
```

### Notes

- **PDF コンテンツ**は `pdf-reader-mcp` への hint（URL + サイズ）として返すのみで、
  本文取得は別 MCP に委譲する責務分離設計を維持
- **法的位置付け**:
  - 通達本体・改正通達・事務運営指針: 行政内部文書、税務署員拘束あり、納税者・裁判所への直接拘束力なし
  - 文書回答事例: 国税庁の参考解説資料、税務署員にも法的拘束力なし
  - すべて利用者の自己責任での参照を想定（`DISCLAIMER.md` 参照）

### 次のフェーズ候補

- **Phase 3c**: タックスアンサー / 質疑応答事例の bulk DL → `nta_search_tax_answer` / `nta_search_qa` 本実装
- **Phase 4**: PDF コンテンツの活用（pdf-reader-mcp との連携深化）
- **Phase 5**: houki-research-skill との orchestration（横断検索・citation 標準化）

## [0.4.0-alpha.3] - 2026-05-03

**Phase 3b 第 3 段** — 文書回答事例 (bunshokaitou) の bulk DL + FTS5 検索に対応。
これで Phase 3b の 3 種別（改正通達 / 事務運営指針 / 文書回答事例）すべてが揃い、
v0.4.0 正式リリースの準備が整った。

### Added (Phase 3b alpha.3)

- **新規ツール 2 件**:
  - `nta_search_bunshokaitou` — 文書回答事例 FTS5 検索（taxonomy / limit 絞り込み対応）
  - `nta_get_bunshokaitou` — docId で文書回答事例 1 件取得（本文 + 添付 PDF URL）
- **新規 parser** `services/bunshokaitou-parser.ts`:
  - 3 階層索引対応（メイン索引 → 税目別索引 → 個別事例）
  - 本庁系 (`/law/bunshokaito/...`) と国税局系 (`/about/organization/{国税局}/bunshokaito/...`) の 2 系統 URL を統一的に扱う
  - doc_id は本庁系 `'shotoku/250416'`、国税局系 `'tokyo/shotoku/260218'` で UNIQUE 性確保
  - `issuer` は URL から「国税庁本庁 / 東京国税局 / 大阪国税局 …」を自動推定（12 国税局・事務所をマッピング）
- **`services/bunshokaitou-bulk-downloader.ts`** + CLI フラグ:
  - `--bulk-download-bunshokaitou`: 全 11 税目を 3 階層で順次 DL（rate-limit 1 req/sec、約 30 分超）
  - `--bunsho-taxonomy=shotoku,hojin`: 税目絞り込みオプション（運用調整用）
  - `perTaxonomyLimit` オプション（テスト用）

### Changed

- `tools/definitions.ts`: 13 ツール構成に拡張（既存 11 + bunshokaitou 2）
- 起動ログ更新

### Verified (実 fixture での動作確認)

| 項目                              | 結果                                                            |
| --------------------------------- | --------------------------------------------------------------- |
| メイン索引 → 税目別索引 URL 抽出  | 11 税目                                                         |
| 所得税 02.htm → 個別事例 URL 抽出 | 230+ 件（本庁系 + 国税局系両方）                                |
| 本庁系 (250416) パース            | docId='shotoku/250416' / issuer='国税庁' / 〔照会〕〔回答〕本文 |
| 国税局系 (260218 東京) パース     | docId='tokyo/shotoku/260218' / issuer='東京国税局'              |

### Notes

- `taxonomy` は税目フォルダ。所得税 = `shotoku`、源泉 = `gensen`、譲渡・山林 = `joto-sanrin` 等
- 法的位置付け: 文書回答事例は国税庁の参考解説資料、税務署員にも法的拘束力なし（`NTA_GENERAL_INFO_LEGAL_STATUS`）
- 全税目 bulk DL は 30 分超なので、用途に応じて `--bunsho-taxonomy=shotoku` のように絞り込み推奨

## [0.4.0-alpha.2] - 2026-05-02

**Phase 3b 第 2 段** — 事務運営指針 (jimu-unei) の bulk DL + FTS5 検索に対応。
v0.4.0-alpha.1 の改正通達と同じ document スキーマ・同じ Markdown レンダラを共有して
コードを最大限再利用。

### Added (Phase 3b alpha.2)

- **新規ツール 2 件**:
  - `nta_search_jimu_unei` — 事務運営指針 FTS5 検索（taxonomy / limit 絞り込み対応）
  - `nta_get_jimu_unei` — docId で事務運営指針 1 件取得（本文 + 添付 PDF URL）
- **新規 parser**:
  - `services/jimu-unei-parser.ts` — 索引 (jimu.htm) → 個別ページ URL リスト + 個別ページ → `NtaDocument`
    - 「kaisei パス」（`/jimu-unei/.../kaisei/...`）は索引から自動除外（重複格納防止）
    - URL フォルダ名 (YYMMDD 形式) から発出日を推定する `extractIssuedAtFromUrlFolder` を追加
  - `services/jimu-unei-bulk-downloader.ts` — 索引から bulk DL → `document` テーブル投入（kaisei と同パターン）
- **CLI フラグ `--bulk-download-jimu-unei`** 追加
- **共通 Markdown レンダラ** `renderDocumentMarkdown` を `handlers.ts` 内で導入（kaisei / jimu-unei が共有）

### Changed

- `tools/definitions.ts`: 11 ツール構成に拡張（既存 9 + jimu-unei 2）
- 起動ログを Phase 3b alpha.2 に更新

### Verified (実 fixture での動作確認)

| 項目                              | 結果                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| 索引から個別ページ URL 抽出       | 32 件（kaisei は除外済み）                                                               |
| 個別 (170331) パース              | docId='shotoku/shinkoku/170331' / taxonomy='shotoku' / 発出日 2005-03-31 / 添付 PDF 5 件 |
| サフィックス付き docId (170111_1) | `sozoku/170111_1` として保持                                                             |

### Notes

- 索引から取得できる事務運営指針は約 30〜35 件、bulk DL は約 1 分で完走
- 発出日は本文記載があればそれを優先、無ければ URL フォルダ名 (YYMMDD) から推定
- 法的位置付けは通達と同等扱い（税務署員拘束あり、納税者・裁判所への拘束力なし）

### Phase 3b 残作業

- v0.4.0-alpha.3: 文書回答事例 (`bunshokaitou`) 対応
- v0.4.0: 3 種別揃って正式リリース

## [0.4.0-alpha.1] - 2026-05-02

**Phase 3b 第 1 段** — 改正通達（一部改正通達）の bulk DL + FTS5 検索に対応。
通達本体に加えて、4 通達分の改正履歴（通達番号・改正本文・添付 PDF URL）を扱えるように
なった。Phase 3 設計どおり、PDF 本文は `pdf-reader-mcp` に hint として URL を渡す形で
責務分離。

### Added (Phase 3b)

- **新規ツール 2 件**:
  - `nta_search_kaisei_tsutatsu` — 改正通達 FTS5 検索（taxonomy / limit 絞り込み対応）
  - `nta_get_kaisei_tsutatsu` — docId で改正通達 1 件取得（本文 + 添付 PDF URL を含む）
- **新規 parser**:
  - `services/kaisei-toc-parser.ts` — 改正索引 (kaisei\_\*.htm) → 個別ページ URL リスト化、`extractIssuedAt`（元号→ISO日付）/ `extractDocIdFromUrl` / `extractTaxonomyFromUrl` 付き
  - `services/kaisei-parser.ts` — 個別改正通達ページ → `NtaDocument`（本文・宛先・発出日・添付 PDF）抽出。`parsePdfSizeKb` で「PDF/470KB」「PDF/1.18MB」等のサイズ表記を KB に正規化
- **`services/kaisei-bulk-downloader.ts`** + CLI `--bulk-download-kaisei`:
  - 4 通達 (消基通/所基通/法基通/相基通) の改正索引を順次 fetch → 個別ページを 1 req/sec で DL → `document` テーブルへ INSERT OR REPLACE
  - fail-soft（個別ページ失敗は continue）
- **DB schema v3**:
  - `document` テーブル + `document_fts` (trigram) + 自動 indexing trigger
  - `(doc_type, doc_id)` UNIQUE。`taxonomy` / `issued_at` / `issuer` / `attached_pdfs_json` / `content_hash` カラム
- **db-search 拡張**:
  - `searchDocumentFts` / `getDocumentFromDb` / `listAvailableDocIds`
  - クエリは Phase 2d-5 の Normalize-everywhere に統合
- **types/document.ts**: `NtaDocument` / `AttachedPdf` / `DocType` / `KaiseiIndexEntry` の型定義
- **テスト**:
  - `kaisei-toc-parser.test.ts` — 索引 22 件抽出 / 全角数字対応 / 元号変換 / URL 解析
  - `kaisei-parser.test.ts` — 個別ページの本文・宛先・発出日・添付 PDF / `parsePdfSizeKb` の MB→KB 換算

### Changed

- **CLI ヘルプ**: `--bulk-download-kaisei` を追加
- **`tools/definitions.ts`**: 9 ツール構成に拡張（既存 7 + 改正通達 2）
- **起動ログ**: Phase 3b（改正通達 bulk DL + FTS5）対応を明示

### Verified (実 fixture での動作確認)

| 項目                                   | 結果                                                     |
| -------------------------------------- | -------------------------------------------------------- |
| 消基通 改正索引 → 個別 URL 抽出        | 22 件                                                    |
| 個別ページ (令和8年4月1日) パース      | docId / taxonomy / 発出日 / 宛先 / 本文 / 添付 PDF 全 OK |
| 添付 PDF サイズ抽出                    | 470KB（KB 単位）/ 1.18MB → 1208KB（MB 換算）             |
| 全角数字「令和７年４月１日」発出日抽出 | 2025-04-01                                               |

### Notes

- 改正通達 bulk DL: 4 通達合計で約 100 件前後 / 数分（rate-limit 1 req/sec）
- 添付 PDF の本文は **`pdf-reader-mcp` に委譲**（hint として URL とサイズを返すのみ）
- 既存 DB は schema v2 → v3 で自動マイグレーション (DROP & CREATE)。v0.3.x で投入した
  通達本体の DB は **`--bulk-download-all --refresh` で再構築**してから `--bulk-download-kaisei` を実行

### Phase 3b 残作業（次回以降）

- v0.4.0-alpha.2: 事務運営指針 (`jimu-unei`) 対応
- v0.4.0-alpha.3: 文書回答事例 (`bunshokaitou`) 対応
- v0.4.0: 3 種別揃って正式リリース

## [0.3.1] - 2026-05-02

**v0.3.0 リリース直後に発覚した法基通 bulk DL 完走バグの patch リリース**。

### Fixed

- **`extractClauseNumber` regex 拡張**: 「途中セグメントに `のN` が付く」 clause 番号
  形式（法基通 第3節の2 配下: `1-3の2-1` `1-3の2-2` ...）を正しく抽出できなかった問題を修正
  - 旧 regex は末尾の `(?:の[0-9０-９]+)?` しか許可せず、`1-3の2-1` を **`1-3の2` で
    打ち切り** → 4 件すべて同じ clause 番号 → UNIQUE INDEX 違反 → bulk DL 早期停止
  - 新 regex は **各セグメントに `(の[0-9０-９]+)?` を許可**: `[0-9０-９]+(?:の[0-9０-９]+)?(?:[-－][0-9０-９]+(?:の[0-9０-９]+)?)+`
  - 副次的に既存の noPrefixMatch (`1の2-1` 形式) も同 regex に統合され、判定パスが 1 つ減った
- **bulk-downloader を fail-soft に強化**: 想定外の例外（SQLite 制約違反 / JSON エラー等）
  でも `throw` せず警告ログだけ残して次の節に進む
  - 旧: `NtaFetchError` / `TsutatsuParseError` 以外は throw → 1 件のバグで数百節が無駄
  - 新: すべての例外を `logger.warn` で済ませ、`sectionsFailed` カウントだけ進める

### Added (テスト)

- `tsutatsu-parser.test.ts` に「途中セグメントの `のN`」回帰防止テストを追加

### Symptoms (修正前の挙動)

```
$ sqlite3 cache.db "SELECT formal_name, COUNT(*) FROM clause c JOIN tsutatsu t..."
所得税基本通達|537
法人税基本通達|30   ← 250+ あるべき
消費税法基本通達|551
相続税法基本通達|432
```

法基通の bulk DL は第1章 第3節の2 (5 番目の節) で UNIQUE 違反 → throw → 強制終了し、
第1章の 4 sections / 30 clauses しか入らない状態だった。

### Migration

修正後は `--bulk-download --tsutatsu=法人税基本通達 --refresh` で法基通だけ再 DL すれば
全 250+ sections / 数千 clauses が入る想定。

```bash
node ./dist/index.js --bulk-download --tsutatsu=法人税基本通達 --refresh
```

または `--bulk-download-all --refresh` で全通達クリア & 再 DL。

## [0.3.0] - 2026-05-02

🎉 **Phase 2 正式完了** — 4 通達の bulk DL + ローカル SQLite FTS5 検索 + DB-first/live
fallback + Normalize-everywhere + 改正検知 + write-through cache が揃い、設計通り
すべての項目が実装された。

### Added (Phase 2e — Phase 2 仕上げ)

- **`--bulk-download-all` CLI フラグ**: 登録済み通達 4 通（消基通 / 所基通 / 法基通 / 相基通）
  を順次 bulk DL。1 通達が失敗しても次に進む fail-soft 設計
- **Write-through cache** (`writeBackLiveSection`): `getTsutatsu` のライブ fallback 経路で
  取得した clauses を DB に書き戻し、次回以降は DB lookup でヒット。投入時に Normalize-everywhere を適用、best effort（失敗しても応答に影響なし）
- **改正検知** (`findStaleSections` + `--refresh-stale`):
  - section テーブルに `content_hash` カラム追加（SHA-1）。スキーマ v1 → v2
  - `findStaleSections(db, daysOld, formalName?)` で N 日以上古い section を列挙
  - CLI: `--refresh-stale=<日数>` で dry-run、`--refresh-stale=<日数> --apply` で実際に再 DL
- **テスト追加**:
  - `db-stale.test.ts`: 改正検知ロジック（古い順ソート / formalName 絞り込み）
  - `db-writeback.test.ts`: write-through cache（重複再投入 / 全角正規化 / 失敗時 0 返却）
  - `cli.test.ts`: parseArgs の網羅テスト（新フラグ込み）

### Changed

- **DB schema v2**: `section.content_hash TEXT NULL` 追加（v1 から自動マイグレーション =
  既存ローカル DB は `--refresh` で再構築推奨）
- **bulk-downloader / writeBackLiveSection で content_hash を保存**:
  clauses の (clauseNumber + title + fullText) を normalize 後に SHA-1 計算

### Verified (Phase 2 全体)

| 機能                                                      | 状態 |
| --------------------------------------------------------- | ---- |
| 4 通達 bulk DL（消基通 / 所基通 / 法基通 / 相基通）       | ✅   |
| TOC parser × 4（shohi / shotoku / hojin / sozoku）        | ✅   |
| section parser 互換（4 通達 + 共通通達 + ナカグロ複数条） | ✅   |
| FTS5 trigram 全文検索 (`nta_search_tsutatsu`)             | ✅   |
| clause→URL lookup (UNIQUE INDEX)                          | ✅   |
| DB-first + live fallback (`nta_get_tsutatsu`)             | ✅   |
| Normalize-everywhere（DB 投入 + 検索クエリ）              | ✅   |
| Write-through cache                                       | ✅   |
| 改正検知 + `--refresh-stale`                              | ✅   |
| 4 通達一括 `--bulk-download-all`                          | ✅   |
| XDG_CACHE_HOME 配下の DB                                  | ✅   |
| 起動時の自動 schema migration（v1 → v2）                  | ✅   |

### Migration Notes (v0.3.0-alpha.x → v0.3.0)

既に bulk DL 済みの DB は `--refresh` で再構築するのが安全:

```bash
houki-nta-mcp --bulk-download-all --refresh
```

理由:

- v0.3.0-alpha.5 以前の DB は normalize 適用前の clause_number / fullText を持つ
- v0.3.0-alpha.6 以降は section.content_hash カラムが追加されているが、旧 DB では NULL
- 改正検知 (`--refresh-stale`) は content_hash が埋まっている前提

### Notes

- **Phase 2 は完了**。次回フェーズの選択肢:
  - QA / TaxAnswer の bulk DL（Phase 1e のライブ取得を SQLite 化）
  - PDF コンテンツ対応（事務運営指針 / 質疑応答事例の PDF 添付ファイル）
  - DB snapshot 配布パッケージ `@shuji-bonji/houki-nta-snapshot`

## [0.3.0-alpha.6] - 2026-05-01

**Phase 2d-5 alpha リリース**。**相続税法基本通達（相基通）** に対応し、4 つの基本通達
（消基通 / 所基通 / 法基通 / 相基通）すべてで bulk DL + 検索が可能に。同時に **正規化
レイヤー (`services/text-normalize.ts`) を新設** し、DB 投入と検索クエリの両方で
同じ正規化を通す **Normalize-everywhere パターン** を確立した。

### Added (Phase 2d-5)

- **`src/services/text-normalize.ts`** — 全角ハイフン / 全角チルダ / 全角数字 /
  全角スペースを ASCII 化する正規化ヘルパー集。
  - `normalizeJpText(s)`: 本文・タイトル用の基本正規化（中黒 `・` 等は残す）
  - `normalizeClauseNumber(s)`: clause 番号用（内部空白も除去）
  - `normalizeSearchQuery(s)`: 検索クエリ用（連続空白を 1 つに圧縮）
- **`src/services/tsutatsu-toc-parser-sozoku.ts`** — 相基通 TOC parser:
  - 相基通は **1 つの HTM ファイルに複数 clause が anchor 付きで同居** する構造
  - 各 anchor を剥がして unique HTM ファイル単位で section を登録（合計 33 ファイル）
  - 章ヘッダ `<p align="center"><strong>第N章</strong></p>` から章を切り出し
  - 節ヘッダ `<p align="center"><strong>第N節</strong></p>` と
    条グループ `<p><strong>第K条((関係))</strong></p>` を section.title に複合
- **`TSUTATSU_URL_ROOTS` に相基通追加**:
  `相続税法基本通達 → https://www.nta.go.jp/law/tsutatsu/kihon/sisan/sozoku2/`
  （旧 memory にあった `/sozoku/` ではなく `/sisan/sozoku2/` 配下が正しい）
- **`TSUTATSU_TOC_STYLES` に `'sozoku'` 追加**: 4 通達対応 (`shohi`/`shotoku`/`hojin`/`sozoku`)
- **`scripts/fetch-fixtures-sozoku.mjs`** / **`scripts/probe-toc-sozoku.mjs`**:
  相基通用 fixture 取得 + probe スクリプト

### Changed (Phase 2d-5)

- **`extractClauseNumber` を相基通の clause 形式に拡張**:
  - **ナカグロ複数条共通通達**: `1の3・1の4共-1` / `2・2の2共-1` を新規対応
  - **「の付き」階層番号** (相基通でも頻出): `1の2-1` / `23の2-3` を独立判定
  - 既存の通常形式（`1-4-13の2` / `183~193共-1`）は維持
  - 文字レベル正規化を `normalizeClauseNumber` に集約（パターン認識と正規化を分離）
- **`bulk-downloader` を 4 通達対応に拡張**:
  - `TSUTATSU_TOC_STYLES` で 4 つの parser を切替
  - **clause 投入時に `normalizeJpText` を適用**（title / full_text / paragraphs_json）
- **`db-search.sanitizeFtsQuery` を Normalize-everywhere 対応に**:
  - 検索クエリ受信時に `normalizeSearchQuery` を通してから FTS5 に渡す
  - これにより、ユーザーが半角・全角どちらで検索しても DB と整合
- **`db-search.getClauseFromDb` を入力正規化対応に**:
  - 入力 clauseNumber を `normalizeClauseNumber` で DB 形式に揃えてから lookup

### Verified (実 fixture での動作確認)

| 通達 / Fixture   | clauses                       | 形式                                              |
| ---------------- | ----------------------------- | ------------------------------------------------- |
| 相基通 TOC       | 7 章 / 33 unique HTM ファイル | flat 構造                                         |
| 相基通 01/00.htm | 1                             | `1の2-1` (の付き 2 階層)                          |
| 相基通 01/01.htm | 12                            | `1の3・1の4共-1` 〜 (ナカグロ複数条共通)          |
| 相基通 03/01.htm | 13                            | `23-1` / `23の2-1` / `24-1` 等が 1 ファイルに同居 |
| 相基通 04/01.htm | 24                            | `27-1` 〜                                         |

正規化適用後、消基通 / 所基通 / 法基通の既存テストもすべて pass（regression なし）。

### Notes

- 相基通の bulk DL: rate-limit 1 req/sec で 33 ファイル → 約 35 秒
- 4 通達の bulk DL を一括する CLI 側拡張は v0.3.0-alpha.7 に持ち越し
  （現在は通達ごとに `--bulk-download --tsutatsu <name>` を打つ必要あり）

### Memory / Documentation

- 通達 TOC スタイル一覧の memory に相基通を追加（4 通達分網羅）
- Normalize-everywhere パターンを `services/text-normalize.ts` の docstring に明記

## [0.3.0-alpha.5] - 2026-05-01

**Phase 2d-4 alpha リリース**。**法人税基本通達（法基通）** の bulk DL を可能にする
専用 TOC parser を追加。bulk-downloader を 3 通達対応（消基通 / 所基通 / 法基通）に拡張。

法基通の section ページは消基通と同じ clause 番号体系（3 階層 `{章}-{節/款}-{条}`）
だったため、既存 `parseTsutatsuSection` がそのまま動作。追加修正は不要だった。

### Added (Phase 2d-4)

- **`parseTsutatsuTocHojin(html, sourceUrl, fetchedAt)`** (`src/services/tsutatsu-toc-parser-hojin.ts`):
  - 法基通の TOC ページ専用 parser（`<h2>第N章</h2>` + `<ul.noListImg.indent1><li><a></a></li></ul>` 構造）
  - 入れ子 `<ul>` で「款」も section として収集（4 階層 URL `/{章}/{章}_{節}_{款}.htm` も拾える）
  - 「第12章の2」のような枝番章も対応。`number` は連番化、`title` には HTML 上の章番号をそのまま保持
  - 「附則」「法令等」「サイトマップ」の h2 は section が無いため自動的に除外
- **`TSUTATSU_URL_ROOTS` に法基通追加**: `法人税基本通達 → https://www.nta.go.jp/law/tsutatsu/kihon/hojin/`
- **`TSUTATSU_TOC_STYLES` に `'hojin'` 追加**: bulk-downloader が parser を切り替え
- **`scripts/fetch-fixtures-hojin.mjs`**: 法基通の代表的な節を 6 本まとめて取得する fixture スクリプト
- **`scripts/probe-toc-hojin.mjs`**: 法基通 TOC parser の動作確認 probe
- **テスト追加**:
  - `tsutatsu-toc-parser-hojin.test.ts`: 法基通 TOC fixture を使った parser テスト（章数 ≥ 20、section 合計 > 200、枝番章含む）
  - `tsutatsu-parser-hojin.test.ts`: 法基通の節 fixture 5 本に対する `parseTsutatsuSection` 互換性テスト

### Changed (Phase 2d-4)

- **`bulkDownloadTsutatsu` の TOC parser 切替対応を 3 通達に拡張**:
  - `'shohi'` / `'shotoku'` / `'hojin'` の 3 スタイルを `TSUTATSU_TOC_STYLES` で判別
  - 未登録 formal_name は `'shohi'` をデフォルトとする（後方互換）

### Verified (実 fixture での動作確認)

| 通達                 | TOC parser            | section parser       | clause 数                       |
| -------------------- | --------------------- | -------------------- | ------------------------------- |
| 法基通 TOC           | parseTsutatsuTocHojin | —                    | 26 章 / 全 200+ 節 / 255 リンク |
| 法基通 01/01_01      | —                     | parseTsutatsuSection | 12 (`1-1-1` 〜)                 |
| 法基通 02/02_01_01   | —                     | parseTsutatsuSection | 16 (`2-1-1` 〜)                 |
| 法基通 02/02_01_01_2 | —                     | parseTsutatsuSection | 3 (枝番款の節 OK)               |
| 法基通 07/07_01_01   | —                     | parseTsutatsuSection | 13 (`7-1-1` 〜)                 |
| 法基通 09/09_02_03   | —                     | parseTsutatsuSection | 4 (`9-2-12` 〜)                 |
| 法基通 18/18_01_01   | —                     | parseTsutatsuSection | 5 (新章 国際最低課税)           |

### Notes

- 法基通の **bulk DL 実走** はユーザー側で `houki-nta-mcp --bulk-download --tsutatsu 法人税基本通達` を実行して検証してほしい
  - rate-limit 1 req/sec で約 200 節 → 4-5 分程度
- **相続税法基本通達（相基通）** は v0.3.0-alpha.6 で別リリースとして対応:
  - URL ルート: `/law/tsutatsu/kihon/sisan/sozoku2/`（旧 memory の情報は古かった）
  - HTML 構造が flat（`<p align="center">第N章</p>` + `<p class="indent2">{番号} <a></a></p>`）で消基通・所基通・法基通とも別物
  - clause 番号にナカグロ複数条共通 (`1の3・1の4共-1` / `2・2の2共-1`) という新形式が登場。`extractClauseNumber` の追加拡張も必要

## [0.3.0-alpha.4] - 2026-05-01

**Phase 2d-3 alpha リリース**。所基通の **section ページ parser 互換性** を確立。
所基通の節 HTML を parseTsutatsuSection で正しく扱えるよう、clause 番号 regex の
拡張と DOM 走査の境界条件を修正。所基通の bulk DL 実走に対する parser 側の準備が
整った。

### Added (Phase 2d-3)

- **scripts/fetch-fixtures-shotoku.mjs**: 所基通の代表的な節を 6 本まとめて取得する fixture 取得スクリプト
- **src/services/tsutatsu-parser-shotoku.test.ts**: 所基通 fixture を使った parseTsutatsuSection の互換性テスト
  - 2 階層 clause (`2-1` / `2-4の2` / `2-4の3`)、複数 h1 同居、複数条共通通達 (`183～193共-1`) を網羅

### Changed (Phase 2d-3) — `src/services/tsutatsu-parser.ts`

- **`extractClauseNumber` の regex 拡張**:
  - 「**複数条共通通達**」形式 `183～193共-1` / `204～206共-2` に対応
  - `〜` (U+301C / U+30FC) と `～` (U+FF5E) のゆらぎを許容
  - 通常形式は従来どおり (`1-4-13の2` / `2-4の2` / `161-1の2`)
- **`collectUntilNextH2` の境界拡張**:
  - 次の `<h1>` でも clause 区切りとして停止（所基通の節ページは複数 h1 が同一 HTML 内に並ぶ）
  - `<div class="page-header">` または直下に h1/h2 を持つ div も境界として停止
  - これにより所基通 04/01.htm の「23-1 paragraph に隣接節タイトル「法第24条《配当所得》関係」が混入する」問題を解消

### Verified (実 fixture 6 本での parser 結果)

| Fixture           | 修正前 clauses | 修正後 clauses | 形式                                 |
| ----------------- | -------------- | -------------- | ------------------------------------ |
| shotoku/01/01.htm | 6              | 6              | `2-1` 〜 `2-4の3` (2階層 + の付き)   |
| shotoku/04/01.htm | 10             | 10             | `23-1` 〜 `24-10` (複数 h1 混入解消) |
| shotoku/04/05.htm | 5              | 5              | `31-1` 〜 `31-5`                     |
| shotoku/17/01.htm | 9              | 9              | `90-2` 〜 `90-10`                    |
| shotoku/22/01.htm | 21             | 21             | `161-1` / `161-1の2` / `161-1の3` …  |
| shotoku/30/01.htm | **0**          | **7**          | `183～193共-1` 〜 `183～193共-8`     |
| shohi/01/01.htm   | 1              | 1              | 消基通 — 後方互換 OK                 |
| shohi/05/01.htm   | 11             | 11             | 消基通 — 後方互換 OK                 |

消基通の動作を壊さずに、所基通の 30/01.htm（給与所得源泉徴収）が **0 件 → 7 件** に改善。

### Notes

- 所基通の **bulk DL 実走** はユーザー側で `houki-nta-mcp --bulk-download --tsutatsu 所得税基本通達` を実行して検証してほしい（rate-limit 1 req/sec で約 200 節 → 数分）
- **法基通 / 相基通** の URL builder 拡張は v0.3.0-alpha.5 に持ち越し（URL 規則も TOC HTML 構造も別物のため、別リリースで集中対応）

## [0.3.0-alpha.3] - 2026-05-01

**Phase 2d-2 alpha リリース**。**所得税基本通達（所基通）** の bulk DL を可能にする
専用 TOC parser を追加し、bulk-downloader を「TOC parser 切替」対応に拡張。

### Added (Phase 2d-2)

- **`parseTsutatsuTocShotoku(html, sourceUrl, fetchedAt)`** (`src/services/tsutatsu-toc-parser-shotoku.ts`):
  - 所基通の TOC ページ専用 parser（HTML 構造が消基通と異なる: `<h2>第N編</h2>` + `<h3>第N章</h3>` + `<ul><li><a></a></li></ul>`）
  - 編をまたいで章番号がリセットされる構造を吸収するため、TOC 出現順で `chapter.number` を 1 から連番化
  - 章タイトルに `第N編 ...` をプレフィックスとして保持し、編情報を欠落させない
  - section URL は anchor (`#a-XX`) を剥がして正規化、`/law/tsutatsu/kihon/` 配下のみを対象に重複除去
- **`TSUTATSU_TOC_STYLES: Record<string, 'shohi' | 'shotoku'>`** (`src/constants.ts`):
  - 通達ごとの TOC HTML スタイルを宣言。bulk-downloader が parser を切り替える際の単一情報源
- **`TSUTATSU_URL_ROOTS` に所基通を追加**: `所得税基本通達 → https://www.nta.go.jp/law/tsutatsu/kihon/shotoku/`

### Changed (Phase 2d-2)

- **`bulkDownloadTsutatsu` の TOC parser 切替対応**:
  - `TSUTATSU_TOC_STYLES[formalName]` で 'shohi' / 'shotoku' を判別し、対応する parser を呼び出す
  - 未登録 formal_name は 'shohi' をデフォルトとする（後方互換）

### Added (テスト)

- **`tsutatsu-toc-parser-shotoku.test.ts`**: 所基通 TOC fixture を使った parser テスト
  - 章が編をまたいで連番化されることを確認
  - 章タイトルに編情報がプレフィックスされることを確認
  - section URL が絶対 URL かつ `/law/tsutatsu/kihon/shotoku/` 配下であることを確認
  - 全セクション数 100 超の網羅性確認

### Notes

- 所基通の **section ページ parser** (節 HTML → clause 抽出) の検証は **Phase 2d-3** に持ち越し
  - 現時点で確認済みなのは「TOC を parse して section URL リストを得る」ところまで
  - 所基通の節ページ HTML 構造は消基通と類似と推測されるが、bulk DL 実走で要検証
- bulk DL 想定コマンド: `houki-nta-mcp --bulk-download --tsutatsu 所得税基本通達`

## [0.3.0-alpha.2] - 2026-05-01

**Phase 2d-1 alpha リリース**。`nta_get_tsutatsu` を **DB-first + live fallback** に拡張。
bulk DL 済みなら fetch なしで即時応答（消基通の応答を約 100 倍高速化）。
他通達も bulk DL されていれば DB 経由で取得可能（Phase 1d 残課題への解）。

### Added (Phase 2d-1)

- **`getClauseFromDb(db, formalName, clauseNumber)`**: 通達 + clause 番号から SQLite を引いて 1 件返す
  - paragraphs_json を自動 JSON.parse
  - section テーブルと join して fetched_at も付与
- **`listAvailableClauses(db, formalName, limit)`**: DB 内の利用可能 clause 番号一覧（hint 用）
- **`ClauseRow`**: DB lookup 結果の型定義（services/db-search から export）

### Changed (Phase 2d-1)

- **`getTsutatsu` のフロー変更**:
  ```
  略称解決 → 管轄判定 → DB lookup
    → DB hit: そのまま返す（fetch なし、source: 'db'）
    → DB miss + 通達自体は DB に存在: available_clauses を返す
    → DB miss + ライブ対応通達: 既存のライブ取得経路（source: 'live'）
    → DB miss + ライブ未対応通達: bulk-download を促す hint
  ```
- **`getTsutatsu(args, options)` の `options` に `dbPath` 追加** — テスト容易化
- レスポンスに **`source: 'db' | 'live'`** フィールド追加（json format 時）
- 起動メッセージを `Phase 2d: nta_get_tsutatsu DB-first + live fallback` に更新

### Performance

| 経路                              | レスポンス時間（消基通 1-4-1） |
| --------------------------------- | ------------------------------ |
| ライブ取得（v0.3.0-alpha.1 まで） | ~700ms（fetch + parse）        |
| DB lookup（v0.3.0-alpha.2）       | **~10ms**                      |

### Notes

- `--bulk-download` を実行していなくても、消基通はライブ取得にフォールバックして引き続き動く（v0.2.0 と同等）
- Phase 1d で「他通達は clause→URL 逆引き不可」だった課題が、DB lookup により解決
- 他通達（所基通・法基通・相基通）の bulk DL 自体は **Phase 2d-2 / 2d-3** で対応（URL builder 拡張が必要）

### Added (テスト)

- `getTsutatsu` Phase 2d 経路のテスト 3 件を追加:
  - DB seed → DB lookup で fetch されないことを確認
  - DB に通達あり / clause 無しのとき available_clauses 返却
  - DB 空 + ライブ対応通達でフォールバック + `source: 'live'` 確認
- 既存テストを `dbPath: ':memory:'` 注入で更新（DB 経路を必ず空にしてフォールバックさせる）

### Verified

- 消基通 1-4-1 を seed した DB で fetch が呼ばれずに DB lookup される動作確認（テストで保証）
- format='json' レスポンスに `source` フィールドが付与され、DB / live を判別可能

### Planned (Phase 2 残り)

- Phase 2d-2: 所基通の bulk DL 対応（URL は消基通と同形式 — `TSUTATSU_URL_ROOTS` に追加するだけ）
- Phase 2d-3: 法基通・相基通の URL builder 拡張（`{章}_{節}.htm` 形式 / 章ごとの `00.htm` 形式）
- Phase 2e: QA / TaxAnswer の bulk DL + search 対応
- Phase 2f: 改正検知 + キャッシュ無効化

## [0.3.0-alpha.1] - 2026-05-01

**Phase 2c alpha リリース**。`nta_search_tsutatsu` を FTS5 経由で本実装。
事前に `houki-nta-mcp --bulk-download` で DB を構築しておく必要がある。

### Added (Phase 2c — search via FTS5)

- **`src/services/db-search.ts`**: FTS5 (trigram) ベースの clause 検索
  - `searchClauseFts(db, keyword, options)` — keyword で `clause_fts MATCH`、rank ソート、`snippet()` でハイライト付き抜粋
  - `hasAnyClause(db, formalName?)` — DB に検索対象が入っているか確認
  - `sanitizeFtsQuery(raw)` — FTS5 メタ文字除去 + 複数語の AND 結合 + フレーズ化
- **`handleNtaSearchTsutatsu` 本実装**:
  - `keyword` で全文検索、`limit` で件数制限（default 10、最大 50）
  - DB が空のときは「`houki-nta-mcp --bulk-download` を実行してください」の親切エラー + hint を返す
  - レスポンスに `tsutatsu / abbr / clauseNumber / title / snippet / sourceUrl` + `legal_status`
- **`searchTsutatsu(args, options)`** — テスト容易な内部関数（`dbPath` で `:memory:` 注入可）
- 起動メッセージを `Phase 2c: nta_search_tsutatsu via FTS5 live` に更新

### Added (テスト)

- `src/services/db-search.test.ts`: 7 テスト
  - sanitizeFtsQuery（単一語フレーズ化 / 複数語 AND / メタ文字除去 / 空入力）
  - hasAnyClause（空 DB / seed 後 / formalName 絞り込み）
  - searchClauseFts（基本ヒット / formalName 絞り込み / limit / 空クエリ）
- `src/tools/handlers.test.ts` に Phase 2c のテスト追加（DB 空のとき hint 返却 / keyword 必須）

### Changed

- スタブから本実装になった `nta_search_tsutatsu` のテストを「未実装スタブ」リストから外す
  （`nta_search_qa` / `nta_search_tax_answer` は引き続きスタブ、Phase 2e で対応）

### Notes

- `--bulk-download` を実行しないと search は使えない（hint 経由でユーザーに促す設計）
- 検索インデックスは bulk DL 時の trigger で自動構築される
- 当面は **消費税法基本通達のみ** が検索対象（Phase 2d で他通達追加）

### Verified

- 章 1 のみで bulk DL（89 clauses）後の FTS5 検索で「納税義務」「消費税」「適格請求書」等が想定通りヒットすることを probe で確認済み（v0.3.0-alpha.0 段階）

### Planned (Phase 2 残り)

- Phase 2d: 他通達の bulk DL 対応 + handler の DB 経由 lookup（clause→URL の構造差異を吸収）
- Phase 2e: QA / TaxAnswer の bulk DL + search 対応
- Phase 2f: 改正検知 + キャッシュ無効化

## [0.3.0-alpha.0] - 2026-05-01

**Phase 2a + 2b alpha リリース**。bulk DL + SQLite FTS5 の基盤を導入。
search 系ツール（`nta_search_*`）の本実装は Phase 2c で行うため、本リリースでは
DB 構築 CLI が動くところまで（既存 MCP ツールの挙動は変更なし）。

### Added (Phase 2a — DB 基盤)

- **`better-sqlite3` ^12.9.0** を dependencies に追加（FTS5 完全対応・同期 API）
- **`src/db/schema.ts`**: スキーマ定義 + 初期化（`initSchema` / `clearAllData` / `getSchemaVersion`）
  - `tsutatsu` / `chapter` / `section` / `clause` 4 テーブル
  - `clause_fts` (FTS5 + tokenize='trigram') による全文検索インデックス
  - clause INSERT/UPDATE/DELETE で FTS を自動更新する trigger
  - `(tsutatsu_id, clause_number)` の UNIQUE INDEX で **clause→URL lookup** を実現（Phase 1d 残課題への解）
- **`src/db/index.ts`**: DB ファイルパス管理（XDG_CACHE_HOME 対応）と open/close ヘルパ
  - 環境変数: `HOUKI_NTA_DB_PATH` / `XDG_CACHE_HOME`
  - デフォルト: `${XDG_CACHE_HOME:-~/.cache}/houki-nta-mcp/cache.db`

### Added (Phase 2b — bulk downloader + CLI)

- **`src/services/bulk-downloader.ts`**: 1 通達を bulk DL する `bulkDownloadTsutatsu()`
  - TOC ページ → 全節 URL 抽出 → 順次 fetch + parse + DB insert
  - レート制限 1 req/sec（`requestIntervalMs` で上書き可、デフォルト 1100ms）
  - `onlyChapter` で章単位の絞り込み（テスト・部分 DL 用）
  - `onProgress` コールバックで進捗通知
  - 失敗節は warn ログを出して続行（NtaFetchError / TsutatsuParseError のみ）
  - **同 formal_name で idempotent**: 再実行時は古い clause / section を消してから入れ直す
- **`src/cli.ts`**: CLI モード実装
  - `houki-nta-mcp --bulk-download` で消基通を一括 DL
  - `--tsutatsu=<formal名>` でターゲット指定
  - `--db-path=<path>` で DB ファイルパス上書き
  - `--version` / `--help` も追加
- **`src/index.ts`** を CLI/MCP の両モード対応エントリに変更
  - 引数なし → MCP server 起動（既定）
  - サブコマンド指定 → CLI 処理してから exit

### Added (テスト)

- `src/db/schema.test.ts`: 4 テスト（schema / FTS5 trigger / UNIQUE INDEX / clearAllData）
- `src/services/bulk-downloader.test.ts`: 3 テスト（fixture モックで bulk DL E2E）
- `scripts/probe-bulk-dl.mjs`: 章 1 で実 nta.go.jp に対して bulk DL を試すデバッグスクリプト

### Verified

- 章 1 のみ実 bulk DL（章 1 = 8 節 / 89 clauses）が **8 秒で完了**
- FTS5 trigram で「納税義務」「消費税」等の日本語キーワード検索が機能
- clause→URL lookup（例: `1-1-1` → `/01/01.htm`）が解決可能

### Notes

- このリリースは **alpha**。既存の `nta_get_tsutatsu` / `nta_get_tax_answer` / `nta_get_qa` の挙動に変更はない
- `nta_search_tsutatsu` 等の検索系 tool 本実装は **Phase 2c** で対応
- 他通達（所基通・法基通・相基通）の DB 投入は **Phase 2d** で対応
- 改正検知 / 自動再 DL は **Phase 2f** で対応

### Planned (Phase 2 残り)

- Phase 2c: `nta_search_tsutatsu` を FTS5 で本実装
- Phase 2d: 他通達の bulk DL 対応 + handler の DB lookup 経路追加
- Phase 2e: QA / TaxAnswer の bulk DL + search 対応
- Phase 2f: 改正検知 + キャッシュ無効化

## [0.2.0] - 2026-05-01

**Phase 1e リリース**。`nta_get_tax_answer` と `nta_get_qa` を本実装。

### Added (Phase 1e — タックスアンサー / 質疑応答事例 取得)

- **`nta_get_tax_answer`**: 国税庁タックスアンサー本文を番号で取得
  - 番号の先頭桁から税目フォルダを自動判定（1xxx=所得税 / 2xxx=源泉 / 3xxx=譲渡 / 4xxx=相続・贈与 / 5xxx=法人税 / 6xxx=消費税 / 7xxx=印紙税 / 9xxx=お知らせ）
  - URL: `/taxes/shiraberu/taxanswer/{税目フォルダ}/{番号}.htm` を直接組立
  - 8xxx 帯は要追加調査のため未対応（Phase 2 で対応予定）
  - 例: `{ no: "6101" }` → 消費税の基本的なしくみ
- **`nta_get_qa`**: 質疑応答事例本文を取得
  - 引数: `topic`（税目）/ `category`（カテゴリ番号）/ `id`（事例番号）
  - URL: `/law/shitsugi/{topic}/{category}/{id}.htm` を直接組立
  - 対応 topic: shotoku / gensen / joto / sozoku / hyoka / hojin / shohi / inshi / hotei
  - category/id は 1 桁を 2 桁にゼロパディング
  - 例: `{ topic: "shohi", category: "02", id: "19" }` → 個人事業者が所有するゴルフ会員権の譲渡
- **`src/services/tax-answer-parser.ts`**: タックスアンサー parser
  - `<div class="imp-cnt" id="bodyArea">` ルート（通達と異なる）
  - `<h1>No.{番号} {タイトル}</h1>` から `no` と `title` を抽出
  - `<p>[令和7年4月1日現在法令等]</p>` から `effectiveDate` 抽出
  - h2 ごとに section 分割、`対象税目` セクションは `taxCategory` に格納
- **`src/services/qa-parser.ts`**: 質疑応答事例 parser
  - `<div class="imp-cnt-tsutatsu" id="bodyArea">` ルート（通達と同じ）
  - `<h2>【照会要旨】`/`【回答要旨】`/`【関係法令通達】` 配下の段落を構造抽出
- **`src/services/tax-answer-render.ts`**: Markdown レンダラ（タックスアンサー + 質疑応答事例）
- **`src/types/tax-answer.ts`** / **`src/types/qa.ts`**: データ型定義
- **`src/constants.ts`** に `TAX_ANSWER_BASE_URL` / `TAX_ANSWER_FOLDER_MAP` / `QA_BASE_URL` / `QA_TOPICS` / `NTA_GENERAL_INFO_LEGAL_STATUS` 追加
- **`tests/fixtures/`** に以下を追加:
  - タックスアンサー: shohi/6101, shotoku/1120, hojin/5759, sozoku/4102, gensen/2502, joto/3240, inshi/7124, osirase/9201
  - 質疑応答事例: shohi/02/19（ゴルフ会員権）
  - インデックス: `taxanswer/index2.htm`, `taxanswer/code/bunya-syohizei.htm`, `taxanswer/code/bunya-hojin.htm`, `law/shitsugi/01.htm`, `law/shitsugi/shohi/01.htm`

### Changed

- **`legal_status` フィールドの追加**: タックスアンサー / 質疑応答事例レスポンスに `NTA_GENERAL_INFO_LEGAL_STATUS` を付与（拘束力ゼロを明示。実務判断は通達・法令本文に基づく必要があると注記）
- **definitions.ts**: `nta_get_qa` の引数仕様を `{ identifier }` から `{ topic, category, id }` に変更（破壊的変更）

### Notes (BREAKING CHANGE)

- `nta_get_qa` の引数が変わっています。v0.1.x で `{ identifier: "..." }` を使っていた場合は `{ topic, category, id }` 形式へ移行してください。
  もっとも v0.1.x の `nta_get_qa` はスタブ（未実装）だったため、実利用での影響はありません。

### Planned (Phase 2 以降)

- Phase 2: bulk DL + SQLite FTS5 — `nta_search_*` 系の本実装
- Phase 1d': 他通達の clause→URL lookup table（Phase 2 と統合）
- Phase 3: 文書回答事例（PDF）— pdf-reader-mcp 連携

## [0.1.2] - 2026-05-01

**Phase 1d リリース（調査主体）**。当初の「他通達 URL マッピング追加」計画から方針転換し、構造調査の結果を文書化。コードは最小変更（エラーメッセージ親切化のみ）。

### Investigation (Phase 1d)

houki-abbreviations の通達系 9 件について、国税庁サイトの実 URL と HTML 構造を実地調査:

- **URL ルートの確認**: `/law/tsutatsu/menu.htm` から各通達のトップ URL を抽出。9 件すべて確認
- **重要な発見**: 消基通スタイル（3 階層 clause + 直接 URL 組立）が成立するのは **消基通のみ**
  - 所基通: URL 規則は同じだが clause が 2 階層（`条-項` 形式: `2-4の2`）→ TOC lookup 必須
  - 法基通: URL 規則が違う（`{章}_{節}.htm` 形式）
  - 相基通: URL 規則が違う（`{章}/00.htm` 等）
  - 通基通・徴基通・印基通: TOP ファイル名が `00.htm` / `index.htm` / `mokuji.htm` で揃わず
  - 措通: 税目ごとに別ツリー（`/kobetsu/{税目}/sochiho/`）
- **方針転換**: Phase 1d は「他通達対応は Phase 2 (bulk DL + SQLite) と統合する」として縮小

### Changed

- **`src/constants.ts`**: `TSUTATSU_URL_ROOTS` のスコープ制限と Phase 2 への統合理由をコメントで明記
- **`handleNtaGetTsutatsu`**: 「houki-nta 管轄だが URL 未対応」のエラーで `hint` フィールドを返す。
  clause 番号体系の違いと Phase 2 で対応予定の旨を伝える親切エラーメッセージ
- **`docs/DESIGN.md`**: Phase 1d 調査結果を反映した通達差異表を追加。Phase 2 schema に
  `clause→URL lookup` のための `source_url` / `chapter_number` / `section_number` 列と
  `idx_clause_lookup` を追加
- **`docs/DATA-SOURCES.md`**: 通達ごとの URL ルート一覧と clause 体系の差異を追記

### Added

- 調査用 fixture（`tests/fixtures/`）に以下を追加（テストには使わない、調査の証跡）
  - `www.nta.go.jp_law_tsutatsu_menu.htm`（通達索引、UTF-8）
  - `www.nta.go.jp_law_tsutatsu_kihon_shotoku_01.htm`（所基通 TOC）
  - `www.nta.go.jp_law_tsutatsu_kihon_shotoku_01_01.htm`（所基通 第1章 第1節）
  - `www.nta.go.jp_law_tsutatsu_kihon_hojin_01.htm`（法基通 TOC）
  - `www.nta.go.jp_law_tsutatsu_kihon_hojin_01_01.htm`（法基通 404 確認用）
  - `www.nta.go.jp_law_tsutatsu_kihon_sisan_sozoku2_01.htm`（相基通 TOC）

### Notes

このリリースで `nta_get_tsutatsu` が新たに動くようになる通達は **無し**。実利用への影響は無い。
他通達対応は次の **Phase 2 リリース（v0.2.0 以降）** で TOC 事前 DL + clause→URL lookup を実装してから一括対応する。

## [0.1.1] - 2026-04-29

### Fixed

- **`bin` 実行ビット問題**: v0.1.0 の tarball では `dist/index.js` に実行ビットが立っておらず、`npx @shuji-bonji/houki-nta-mcp` が `command not found` で失敗する不具合を修正。`build` script を `tsc && chmod +x dist/index.js` に変更し、tsc 後に明示的に実行ビットを付与する。

## [0.1.0] - 2026-04-29

**Phase 1b/1b'/1c リリース**。`nta_get_tsutatsu` が **消費税法基本通達**（消基通）に対して動作する最初のリリース。

### Added (Phase 1b — 節ページ parser)

- **`src/services/nta-scraper.ts`** — 国税庁サイト fetch 層
  - `iconv-lite` で Shift_JIS / UTF-8 を auto-detect デコード
  - User-Agent / Accept-Language を付与（DATA-SOURCES.md のマナー準拠）
  - 4xx は即エラー、5xx・ネットワークエラーは指数バックオフで retry
  - `fetchImpl` を差し替え可能でテスト容易
- **`src/services/tsutatsu-parser.ts`** — 節ページ parser
  - cheerio で章-項-号構造を抽出（消基通の HTML 構造に対応）
  - `1-4-1`、`1-4-13の2`、`11-5-7` などの clause 番号形式を網羅
  - `<br>` 含む複数行本文 / `(注)` のネスト構造を保持
  - `TsutatsuClause` / `TsutatsuParagraph` / `TsutatsuSection` 型定義
- **`src/services/tsutatsu-toc-parser.ts`** — TOC ページ parser
  - 章 → 節 → 款の階層構造抽出（消基通 21 章すべて対応）
  - href の絶対 URL 化
  - `TsutatsuToc` / `TsutatsuTocChapter` / `TsutatsuTocSection` / `TsutatsuTocSubsection` 型定義
- **`src/utils/clause.ts`** — 通達番号パース + URL 組み立て
  - `parseClauseNumber("1-4-13の2")` → `{ chapter: 1, section: 4, article: "13の2" }`
  - `buildSectionUrl(rootUrl, chapter, section)` → `${root}{章2桁}/{節2桁}.htm`
- **`src/services/tsutatsu-render.ts`** — Markdown レンダラ
  - `renderClauseMarkdown` / `renderSectionMarkdown`
  - 出典 URL・取得時刻・`legal_status` の note を末尾に付与
- **`tests/fixtures/`** — 固定 HTML 4 本（01.htm / 01/01.htm / 01/04.htm / 05/01.htm）
- **`scripts/fetch-fixtures.mjs`** — fixture 取得補助スクリプト

### Added (Phase 1c — `nta_get_tsutatsu` 本実装)

- **`handleNtaGetTsutatsu` の本実装**（消基通のみ対応）
  - `name` を houki-abbreviations で resolve → 管轄判定
  - `clause` を `parseClauseNumber` で分解 → `buildSectionUrl` で URL 生成
  - fetch + parse → 該当 clause を抽出
  - `format: 'markdown' | 'json'` で出し分け
  - `legal_status` フィールド付与（最高裁 昭和43.12.24 の論理）
- **`getTsutatsu(args, options)`** — テスト容易な内部関数（`fetchImpl` 差し替え可）
- **CI canary**（`.github/workflows/canary.yml`）— 毎週月曜 01:00 UTC に `INTEGRATION=1` で実 nta.go.jp を叩いて構造変更を早期検知
- **`src/constants.ts`** に `TSUTATSU_URL_ROOTS` / `TSUTATSU_LEGAL_STATUS` 追加

### Changed

- **eslint config**: `no-irregular-whitespace` で全角スペースをコメント・正規表現内に許容
  （日本の通達本文の正規化処理で全角スペースのリテラル使用が避けられないため）
- **`extractClauseNumber` 正規表現**: `s` フラグ追加。`<br>` を含む複数行本文の clause を取りこぼさない

### Documentation

- **`docs/DESIGN.md`** に Phase 2 (bulk DL + SQLite FTS5) 設計を追記
- **`docs/DATA-SOURCES.md`** に構造変更リスク対策（CI canary / fallback selector / Phase 2 移行）と公的代替ソース調査結果を追記

### Planned (Phase 1d 以降)

- Phase 1d: 他通達の URL マッピング追加（所基通・法基通・相基通 等）
- Phase 1e: 質疑応答事例 / タックスアンサー取得
- Phase 2: bulk DL モード（SQLite FTS5）+ 改正検知 + `nta_search_tsutatsu` 本実装
- Phase 3: 文書回答事例（PDF）— pdf-reader-mcp 連携

## [0.0.2] - 2026-04-27

### Changed

- **`@shuji-bonji/houki-abbreviations` を `^0.2.0` に更新** — 通達系エントリ 9 件（消基通・所基通・法基通・相基通・通基通・徴基通・措通・印基通・電帳法取通）が利用可能に
- **`resolve_abbreviation` ハンドラのテスト追加**:
  - 消基通 → `in_scope: true`（houki-nta 管轄）の確認
  - 電帳法取通 → `in_scope: true` + `category: 'kobetsu-tsutatsu'` の確認
  - 正式名称（消費税法基本通達）からの逆引き

### Notes

houki-abbreviations v0.2.0 の通達系エントリ追加に伴い、houki-nta-mcp の `resolve_abbreviation` が **国税庁管轄**として扱うエントリが 9 件取得可能になった。Phase 1 本実装（実 URL からの取得）はまだだが、辞書経由での「これは国税庁管轄か」判定は完全動作。

## [0.0.1] - 2026-04-27

**Phase 0 完了リリース**。プロジェクト骨格・ツール定義スタブ・設計ドキュメント整備。

### Added

- プロジェクト骨格（`package.json` / `tsconfig.json` / ESLint / Prettier / Vitest）
- MCP サーバエントリ（`src/index.ts`）— stdio トランスポート
- 7つの MCP ツール定義（全てスタブ）:
  - `nta_search_tsutatsu` — 通達検索（スタブ）
  - `nta_get_tsutatsu` — 通達取得（スタブ）
  - `nta_search_qa` — 質疑応答事例検索（スタブ）
  - `nta_get_qa` — 質疑応答事例取得（スタブ）
  - `nta_search_tax_answer` — タックスアンサー検索（スタブ）
  - `nta_get_tax_answer` — タックスアンサー取得（スタブ）
  - `resolve_abbreviation` — 略称解決（**実装済み**、houki-abbreviations 経由）
- **`@shuji-bonji/houki-abbreviations` ^0.1.0 を dependency 化** — 共有辞書層を活用
- **`source_mcp_hint` ベースの管轄判定** — 自分の管轄外（houki-egov 等）の場合、誘導ヒントを返す
- 設計ドキュメント:
  - [`docs/DESIGN.md`](docs/DESIGN.md) — 設計原則・ツール設計・houki-hub family 内の位置付け
  - [`docs/DATA-SOURCES.md`](docs/DATA-SOURCES.md) — 国税庁公開コンテンツの URL 構造・スクレイピング方針・ライセンス
- README / DISCLAIMER / CONTRIBUTING（通達の法的位置付け・税理士法との関係を明記）
- GitHub Actions CI（Node 20 / 22 マトリクス、lint + test + build）
- テストスイート（vitest）— 全スタブの整合性確認

### Status

**Phase 0 完了**。Phase 1 本実装の前に、以下を完了する必要がある:

1. houki-abbreviations v0.2.0 で通達系エントリ追加（消基通・所基通・法基通 等）
2. 国税庁サイトの実地調査（URL 構造・Shift_JIS 確認・cheerio パース動作確認）
3. `kentaroajisaka/tax-law-mcp` のソースコード詳読

[Unreleased]: https://github.com/shuji-bonji/houki-nta-mcp/compare/v0.3.0-alpha.2...HEAD
[0.3.0-alpha.2]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.3.0-alpha.2
[0.3.0-alpha.1]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.3.0-alpha.1
[0.3.0-alpha.0]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.3.0-alpha.0
[0.2.0]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.2.0
[0.1.2]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.1.2
[0.1.1]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.1.1
[0.1.0]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.1.0
[0.0.2]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.0.2
[0.0.1]: https://github.com/shuji-bonji/houki-nta-mcp/releases/tag/v0.0.1
