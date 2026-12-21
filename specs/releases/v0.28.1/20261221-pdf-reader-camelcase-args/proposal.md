---
approved: 2026-12-21
pr: 170
implementation: required
targets: [nta_inspect_pdf_meta]
---

# 変更: `nta_inspect_pdf_meta` の `next_actions[].example` を pdf-reader-mcp 0.39.0 以降の引数名（camelCase）にする

- 対象: `nta_inspect_pdf_meta` の `specs/current/nta_inspect_pdf_meta/spec.md`
- 実装の変更の補足: 下の「実装の変更」
- 状態: 取り込み済み（v0.28.1）
- 起こした日: 2026-12-21（JST）
- 起こした役: Spec Steward
- 対象 Issue: なし（起票するかは下の「人が判断すること」5）
- 出発点: pdf-reader-mcp 0.39.0 の CHANGELOG（引数名を camelCase に変えた。pdf-agent-stack#75）と 0.41.0 の CHANGELOG（古い名前を `INVALID_ARGUMENT` で断る）。houki-research-skill 0.21.5 は「nta が返す例は直してから渡す」と書いて回避している
- 差分の書き方: 見出しの単位（MODIFIED 009・012・014）。ID の無い節（「処理の流れ」の図の 1 か所）は、差分の spec.md の冒頭の指示どおりに書き換える
- 前提: main の `5425cd3`（版 0.28.0）から切った。2026-12-21 JST に GitHub から clone した main と、shuji の Mac の作業コピーの main が同じ `5425cd3` であることを確かめた。`specs/changes/` には承認済みの `20261215-canary-cdn-blocked/` が残っている（0.28.0 の Publisher の取り込みが未実施。この差分とは別の機能なので衝突しない）
- 版: 0.28.1（patch。下の「人が判断すること」3）

## なぜ変えるか

`nta_inspect_pdf_meta` の `next_actions` は、pdf-reader-mcp にそのまま渡せる引数を `example` に入れる（SPEC-NTA-INSPECT-PDF-META-009・012・014）。その引数名は pdf-reader-mcp 0.38.0 までの snake_case（`file_path`・`split_columns`）である。

pdf-reader-mcp は 0.39.0（2026-12-19）で引数名を camelCase に変え（`file_path` → `filePath`、`split_columns` → `splitColumns` など 15 個）、0.41.0（2026-12-19）から古い名前を含む呼び出しを、新しい名前を同時に渡しても、`INVALID_ARGUMENT`（`detail.reason: "RENAMED_ARGUMENT"`）で断る。今の npm の最新は 0.46.0 である。

そのため、0.41.0 以降の pdf-reader-mcp を使っている利用者が `next_actions[].example` をそのまま渡すと、1 回目の呼び出しが必ず断られる。pdf-reader-mcp の応答の `next_actions[0].example` に新しい名前の引数が入るので 2 回目で通るが、`nta_inspect_pdf_meta` の「そのまま渡せる形で返す」という約束（012）が守られていない。

## 今の動き（v0.28.0）

2026-12-21 JST に、main `5425cd3` の `src/services/pdf-meta.ts`（`buildPdfNextActions`・`pdfReaderAction`）と、pdf-reader-mcp 0.46.0 の npm パッケージの `dist/schemas/tier1.js`・`tier2.js`・`dist/tools/legacy-arguments.js` を読んだ。

| 場面 | `action` | 今の `example` | pdf-reader-mcp 0.41.0 以降で渡したとき |
| --- | --- | --- | --- |
| 保存していない新旧対照表（`comparison`） | `pdf-reader-mcp:read_url` | `{ url, split_columns: 2 }` | `INVALID_ARGUMENT`（`split_columns` → `splitColumns`） |
| 保存していないほかの PDF | `pdf-reader-mcp:read_url` | `{ url }` / `{ url, pages: "1" }` | 通る（1 語の引数名は変わっていない） |
| 保存した `tables` の PDF | `pdf-reader-mcp:extract_tables` | `{ file_path }` | `INVALID_ARGUMENT`（`file_path` → `filePath`） |
| 保存した `text` の PDF | `pdf-reader-mcp:read_text` | `{ file_path }` | 同上 |
| 保存した `unknown` の PDF | `pdf-reader-mcp:summarize` | `{ file_path }` | 同上 |
| 汎用の 1 件 | `read_pdf` | `{ url }` / `{ url, path }` | pdf-reader-mcp 向けではないので関係しない |

`reason` の文（例: 「表が 0 件（タグ無し）なら read_text に split_columns: 2 を付けて同じ file_path を読む」）と、`nta_get_*` の Markdown の「添付 PDF」節の先頭の案内（「新旧対照表は `split_columns: 2`」）、tools/list の `nta_inspect_pdf_meta` の `description`（「extract_tables / read_text に file_path」）も古い名前を書いている。これらは仕様 ID の外で、実装 PR で直す（下の「実装の変更」）。

## 変えた後の動き

1. **保存していない新旧対照表の `example` を `{ url, splitColumns: 2 }` にする（INSPECT-PDF-META-009、MODIFIED）。** 表の 1 行と例の文を直す。ほかの行は変えない
2. **保存した PDF の `example` を `{ filePath: <saved[].path> }` にする（INSPECT-PDF-META-012、MODIFIED）。** 見出しと本文の `file_path` を `filePath` にし、pdf-reader-mcp 0.39.0 以降の引数名であることを書く。例に `example` の形を足す
3. **保存した `unknown` の PDF の `example` を `{ filePath: <saved[].path> }` にする（INSPECT-PDF-META-014、MODIFIED）。**
4. **「処理の流れ」の図の `file_path` を `filePath` にする（ID の無い節）。**

## 変わる仕様 ID

| 種類     | 仕様 ID                                       |
| -------- | --------------------------------------------- |
| ADDED    | なし                                          |
| MODIFIED | SPEC-NTA-INSPECT-PDF-META-009・012・014（ID の無い節: 「処理の流れ」の図） |
| REMOVED  | なし                                          |

ADDED 0、MODIFIED 3、REMOVED 0。

## 変わらない振る舞い

- `next_actions` の件数・順・`action` の値（`pdf-reader-mcp:<tool>` の書式）
- 汎用の `read_pdf` の `example`（`{ url }`、保存済みなら `{ url, path }`）。pdf-reader-mcp 向けではなく、`path` は `saved[].path` の項目名に合わせている
- `saved[]` の項目名（`url`・`path`・`bytes`・`cached`・`error`）と、`attachedPdfs[]` の項目名（`read_strategy`・`layout_note` など）。houki-nta-mcp 自身の応答の項目名は、この差分では変えない
- `pages`・`url` を使う `example`（1 語の引数名は pdf-reader-mcp で変わっていない）
- `save`・`kind` など、`nta_inspect_pdf_meta` の入力

## 互換性（0.28.1 の CHANGELOG に書くもの）

| 場面 | 0.28.0 | 0.28.1 |
| --- | --- | --- |
| 保存していない新旧対照表の `next_actions[].example` | `{ url, split_columns: 2 }` | `{ url, splitColumns: 2 }` |
| 保存した PDF の `next_actions[].example` | `{ file_path: <path> }` | `{ filePath: <path> }` |
| pdf-reader-mcp 0.41.0 以降にそのまま渡したとき | `INVALID_ARGUMENT`（`RENAMED_ARGUMENT`） | 通る |
| pdf-reader-mcp 0.38.0 以前にそのまま渡したとき | 通る | 断られる（`filePath`・`splitColumns` を知らない） |

pdf-reader-mcp 0.38.0 以前と 0.41.0 以降の両方で通る `example` は作れない。0.41.0 以降は古い名前を、新しい名前と並べても断るためである（`legacy-arguments.js` の `findLegacyKeys`。値が同じでも断る）。README と CHANGELOG に「pdf-reader-mcp 0.39.0 以降を前提にする」と書く。

CHANGELOG の文の案:

```markdown
### Fixed

- `nta_inspect_pdf_meta` の `next_actions[].example` を、pdf-reader-mcp 0.39.0 以降の引数名にしました。保存した PDF は `{ filePath }`（0.28.0 までは `{ file_path }`）、保存していない新旧対照表は `{ url, splitColumns: 2 }`（0.28.0 までは `{ url, split_columns: 2 }`）です。pdf-reader-mcp は 0.41.0 から古い名前の呼び出しを `INVALID_ARGUMENT` で断るため、0.28.0 までの例をそのまま渡すと 1 回目が必ず失敗していました
  - pdf-reader-mcp 0.38.0 以前は新しい名前を受け付けません。pdf-reader-mcp を 0.39.0 以降にしてください
  - `reason` の文、`nta_get_*` の Markdown の「添付 PDF」節の先頭の案内、tools/list の `nta_inspect_pdf_meta` の説明も新しい名前にしました
```

## 呼び出し例への影響

- houki-research-skill: 0.21.5 の文書に「houki-nta-mcp が返す例は直してから渡す」と書いた回避の文がある（ブランチ `fix/pdf-reader-camelcase-args`）。houki-nta-mcp 0.28.1 を publish した後、Skill の側で回避の文を外し、`scripts/mcp-refs.config.json` の houki-nta-mcp の版を上げる。Skill の側の別の PR にする
- houki-hub `site/docs/specs/houki-nta/nta_inspect_pdf_meta.md` は `specs/current/` から作るページで、取り込みの後に hub の側で作り直す。tools/list の `description` が変わるので、`site/docs/reference/mcp/houki-nta.md` も作り直す

## 実装 PR で直す文書

| #   | 場所 | 直すこと |
| --- | --- | --- |
| 1   | CHANGELOG 0.28.1 | 上の「互換性」の文 |
| 2   | README の「添付 PDF の読み方を返し、読み手は固定しない」の箇条 | `file_path` を `filePath` にし、pdf-reader-mcp 0.39.0 以降を前提にすることを書く |
| 3   | `docs/PHASE4-PDF.md` の `next_actions` の例（`"file_path": …`）と kind ごとの表（`extract_tables { file_path }`、`read_url { url, split_columns: 2 }` など） | 新しい名前にする |
| 4   | `docs/HOUKI-FAMILY-INTEGRATION.md` のシーケンス図と手順（`extract_tables({ file_path: … })`、「`extract_tables` は `file_path` しか受け取らない」） | 新しい名前にする |
| 5   | houki-hub `site/docs/specs/houki-nta/nta_inspect_pdf_meta.md`・`site/docs/reference/mcp/houki-nta.md`（別の PR） | 取り込みの後に作り直す |

CHANGELOG の過去の版の節と `docs/issues/pdf-reader-mcp-feedback-2026-05-06.md`（2026-05 の記録）は、その時点の名前のまま残す。

## 実装の変更

- `src/services/pdf-meta.ts`:
  - `pdfReaderAction` の `example` の `file_path` を `filePath`、`split_columns` を `splitColumns` にする
  - 同じ関数の `reason` の文の `split_columns: 2` を `splitColumns: 2`、`file_path` を `filePath` にする
  - `buildPdfNextActions` の JSDoc の `file_path` を `filePath` にする
  - `nta_get_*` の Markdown の「添付 PDF」節の先頭の案内の `split_columns: 2` を `splitColumns: 2` にする
- `src/services/pdf-files.ts`: 冒頭のコメントの `file_path` を `filePath` にする
- `src/tools/definitions.ts`: `nta_inspect_pdf_meta` の `description` の「extract_tables / read_text に file_path」を「extract_tables / read_text / summarize に filePath」にする（今の文は `summarize` を書いていない。014 で `summarize` を返している）
- 受入テスト（Test Designer）: 既存のテストの期待値を直す。2026-12-21 JST に `grep -rn "file_path\|split_columns" src --include=*.test.ts` で探した箇所:
  - `src/services/pdf-meta.test.ts` の 286・300・308・323〜325・346 行（009・012・014 の期待値と `it` の名前）
  - `src/tools/handlers.test.ts` の 1336・1372・1405・1412 行
  - `src/tools/spec-20260927-get-responses.test.ts` の 1167・1193 行
  - 新しいテスト: `next_actions` のどの `example` にも、pdf-reader-mcp が断る古い名前（0.39.0 の CHANGELOG の 15 個）が入っていないこと。保存した場合と保存していない場合の両方で、`Object.keys(example)` を確かめる。`describe` には 009・012・014 の ID を入れる
  - `nta_get_*` の Markdown の案内の文を確かめるテストがあれば（`pdf-meta.test.ts` の 177 行は先頭の文だけを見ている）、`splitColumns: 2` を含むことを足すかは Test Designer が決める

## publish の前の確認

1. 受入テストが `npm test` で通り、`npm run check` が通る。作業コピーで `npm run build` する
2. shuji の Mac で、`save: true` で `nta_inspect_pdf_meta` を呼び、返った `next_actions[0].example` をそのまま pdf-reader-mcp（0.41.0 以降）の `extract_tables` に渡して、`INVALID_ARGUMENT` にならないことを確かめる。保存していない新旧対照表の `read_url { url, splitColumns: 2 }` も同じように確かめる
3. 結果を実装 PR の本文に書く

## 取り込みのとき（Publisher）

- MODIFIED の 009・012・014 を、`specs/current/nta_inspect_pdf_meta/spec.md` の同じ ID の節と丸ごと置き換える。差分の spec.md の冒頭の指示どおりに、「処理の流れ」の図の 1 か所を書き換える。Issue を起票したときは「関連する Issue」に番号を書き足す
- current の spec.md の front matter と本文には、この差分の承認を書き足さない（AGENTS.md の「承認の記録」）
- この差分のフォルダーを `specs/releases/v0.28.1/20261221-pdf-reader-camelcase-args/` へ移し（`git mv`）、この proposal.md の「状態」を「取り込み済み（v0.28.1）」にする
- 0.28.0 の `20261215-canary-cdn-blocked/` の取り込みが先に済んでいなければ、同じ取り込みの中で先にそちらを `specs/releases/v0.28.0/` へ移す（どちらを先にしても衝突はしない）
- 移した後、`npx spec-ids check` と `npx spec-ids pr-scope` が通ること、`npx spec-ids history nta_inspect_pdf_meta` にこの差分が v0.28.1 で出ることを確かめる

## 人が判断すること

1. **`example` の引数名。** 案は (A) camelCase だけ（`filePath`・`splitColumns`） / (B) snake_case と camelCase の両方を入れる / (C) snake_case のまま、`reason` に新しい名前を書く。B は、pdf-reader-mcp 0.41.0 以降が古い名前を新しい名前と並べても断るので通らない。C は今の問題が残る。**勧める: A**
2. **pdf-reader-mcp 0.38.0 以前の利用者。** 案は (A) 0.39.0 以降を前提にし、README と CHANGELOG に書く / (B) `example` を pdf-reader-mcp の版ごとに出し分ける。houki-nta-mcp は相手の pdf-reader-mcp の版を知る手段を持たない。**勧める: A**
3. **版。** 案は (A) 0.28.1（patch。応答の `example` の中身の不具合の修正で、houki-nta-mcp 自身の入力と応答の項目名は変わらない） / (B) 0.29.0（minor。`example` のキーが変わり、0.38.0 以前の pdf-reader-mcp に渡すと断られるようになる）。**勧める: A**
4. **houki-nta-mcp 自身の応答の項目名（`read_strategy`・`layout_note`・`saved[].path` など）。** pdf-reader-mcp に合わせて camelCase にするかは、この差分の外にする（応答の形が変わり、houki-research-skill と houki-hub の文書も直す必要がある）。**勧める: この差分の外**
5. **Issue。** 案は (A) 起票せず、この差分の proposal.md を記録にする / (B) houki-nta-mcp に Issue を立て、実装 PR に `Closes` を書く。**勧める: B**（Skill の回避の文を外す作業と結び付けやすい）。B のときは、Issue の番号を「対象 Issue」と CHANGELOG の文に足す
6. **承認日と PR 番号。** この proposal.md の front matter の `approved:`（`YYYY-MM-DD`、JST）と `pr:`（`#` を付けない番号）を、shuji がマージの前にこのブランチで書く

## 確かめた値

| 何を | 結果 | いつ・どうやって | 使った仕様 ID |
| --- | --- | --- | --- |
| 起点 | main `5425cd3`。GitHub の main と shuji の Mac の作業コピーの main が同じ | 2026-12-21 JST、clone と device の `git --no-optional-locks log` | — |
| pdf-reader-mcp の引数名 | `ReadUrlSchema` は `url`・`pages`・`responseFormat`・`splitColumns`・`compactWhitespace`（strict）。`ExtractTablesSchema`・`SummarizeSchema`・`ReadTextSchema` は `filePath` | 2026-12-21 JST、`npm pack @shuji-bonji/pdf-reader-mcp@0.46.0` の `dist/schemas/` | 009・012・014 |
| 古い名前の扱い | 0.41.0 から、古い名前が 1 つでもあれば新しい名前と並べても `INVALID_ARGUMENT`（`RENAMED_ARGUMENT`）。古い名前は 15 個（`LEGACY_ARGUMENT_NAMES`） | 同上、`dist/tools/legacy-arguments.js` と CHANGELOG の 0.39.0・0.41.0 | 009・012・014 |
| houki-nta-mcp が返す古い名前 | `example` の `file_path`（3 か所）・`split_columns`（1 か所）、`reason` の文 2 か所、Markdown の案内 1 か所、tools/list の `description` 1 か所 | 2026-12-21 JST、`grep -rn "file_path\|split_columns" src` | 009・012・014 |
| houki-egov-mcp | `src/` に `file_path`・`split_columns` は無い | 2026-12-21 JST、shuji の Mac の作業コピー（`3642738`）で grep | — |

## 確かめていない点

1. pdf-reader-mcp 0.39.0 と 0.40.0（古い名前を受け付けて注記を足す版）の利用者が、新しい名前の `example` をそのまま渡して通ること。CHANGELOG では 0.39.0 から新しい名前が正である
2. ほかの PDF 読み取りツール（汎用の `read_pdf` を受ける側）への影響。`read_pdf` の `example` は変えないので、無いと見ている

## この差分の外で見つけたこと

1. **houki-nta-mcp 自身の応答の項目名の書き方。** `read_strategy`・`layout_note`・`legal_status` などは snake_case で、`attachedPdfs`・`docType` などは camelCase である。pdf-reader-mcp が 0.39.0 で揃えた理由（family の中で書き方が混ざると、呼び出し側がサーバーごとの書き方を覚える必要がある）は houki-nta-mcp にも当てはまる。揃えるかは別に決める（上の「人が判断すること」4）
2. **0.28.0 の `20261215-canary-cdn-blocked/` が `specs/changes/` に残っている。** 0.28.0 は publish 済みで、Publisher の取り込み（`specs/current/cli_health_check/spec.md` へ、`specs/releases/v0.28.0/` へ）が未実施である
