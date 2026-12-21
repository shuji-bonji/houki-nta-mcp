# 差分: nta_inspect_pdf_meta（20261221-pdf-reader-camelcase-args）

`specs/current/nta_inspect_pdf_meta/spec.md` に対する差分です。見出しの単位で置き換えます。

- `MODIFIED` の `### SPEC-…` は、current の同じ ID の節（見出しから次の `###` または `##` の手前まで）を丸ごと置き換える
- 「処理の流れ」の図の節点 `T` の文の `保存できた PDF は file_path を渡す形にする（012）` を `保存できた PDF は filePath を渡す形にする（012）` にする。図のほかの節点は変えない
- Issue を起票したときは（proposal.md の「人が判断すること」5）、冒頭の「関連する Issue」の末尾に `、#<番号>（next_actions の例を pdf-reader-mcp 0.39.0 以降の引数名にする。0.28.1）` を足す
- 「アクター」、「入力」、「できないこと」、「未決」は変えない

## MODIFIED

### SPEC-NTA-INSPECT-PDF-META-009 next_actions に kind ごとの呼び出し例と汎用の 1 件を付ける

`attachedPdfs` が 1 件以上あるとき、`next_actions` を付ける。内容は次のとおり。

- 応答に含まれる `kind` ごとに 1 件（同じ `kind` の中では先頭の PDF を使う）。順は SPEC-NTA-INSPECT-PDF-META-002 の `kind` の順
- 最後に汎用の 1 件。`action` は `read_pdf`。`example` は先頭の PDF の `url`（保存済みならそれに `path` を加える）。pdf-reader-mcp が無い環境で、使っている PDF 読み取りツールに渡すためのもの
- `example` は引数だけを持つ（`mcp` / `tool` は入れない）

保存していない PDF（`save` を渡さないか、保存に失敗した）の 1 件は、`action` が `pdf-reader-mcp:read_url` で、`example` は次のとおり。

| `read_strategy`          | `example`                   |
| ------------------------ | --------------------------- |
| `tables`（`comparison`） | `{ url, splitColumns: 2 }`  |
| `tables`（`attachment`） | `{ url }`                   |
| `text`                   | `{ url }`                   |
| `sample`                 | `{ url, pages: "1" }`       |

例: 「新旧対照表」と「別紙1 計算明細書」のある改正通達を `save` 無しで呼ぶと、`next_actions` の `action` は `pdf-reader-mcp:read_url`・`pdf-reader-mcp:read_url`・`read_pdf` の 3 件で、`example` は順に `{ url: "…/a.pdf", splitColumns: 2 }`・`{ url: "…/b.pdf" }`・`{ url: "…/a.pdf" }` になる（v0.28.0 では、1 件目の `example` は `{ url: "…/a.pdf", split_columns: 2 }` だった）。

`example` の引数名は pdf-reader-mcp 0.39.0 以降のもの（camelCase）である。pdf-reader-mcp は 0.41.0 から 0.38.0 までの名前（`split_columns` など）を含む呼び出しを `INVALID_ARGUMENT` で断る。

### SPEC-NTA-INSPECT-PDF-META-012 保存した PDF の next_actions は filePath を渡す形にする

保存に成功した PDF の `next_actions` の 1 件は、`example` に `url` の代わりに `{ filePath: <saved[].path> }` を持つ。`filePath` は pdf-reader-mcp 0.39.0 以降の引数名である（0.38.0 までは `file_path`。0.41.0 からは `file_path` を含む呼び出しを `INVALID_ARGUMENT` で断る）。`action` は `read_strategy` が `tables` なら `pdf-reader-mcp:extract_tables`、`text` なら `pdf-reader-mcp:read_text`。汎用の `read_pdf` の `example` は `{ url, path }` になる（`path` は `saved[].path` の項目名で、pdf-reader-mcp の引数名ではない）。

例: `comparison`・`related`・`unknown`（取得に失敗）の 3 件を `save: true` で呼ぶと、`next_actions` の `action` は `pdf-reader-mcp:extract_tables`・`pdf-reader-mcp:read_text`・`pdf-reader-mcp:read_url`・`read_pdf` の 4 件になり、`example` は順に `{ filePath: "<comparison の saved[].path>" }`・`{ filePath: "<related の saved[].path>" }`・`{ url: "<unknown の URL>", pages: "1" }`・`{ url: "<comparison の URL>", path: "<comparison の saved[].path>" }` になる（v0.28.0 では、1 件目と 2 件目の `example` は `{ file_path: … }` だった）。

### SPEC-NTA-INSPECT-PDF-META-014 保存した `unknown` の PDF の next_actions は、先に中身を確かめる形にする

保存に成功した PDF のうち `read_strategy` が `sample`（`kind` が `unknown`）のものは、`next_actions` の 1 件の `action` を `pdf-reader-mcp:summarize` にし、`example` を `{ filePath: <saved[].path> }` にする。SPEC-NTA-INSPECT-PDF-META-012 の `tables` / `text` と並ぶ 3 つ目の場合である。

例: `unknown` の PDF 1 件だけの文書を `save: true` で呼び、保存に成功すると、`next_actions[0]` は `action: "pdf-reader-mcp:summarize"`・`example: { filePath: "<saved[0].path>" }` になる（v0.28.0 では `example: { file_path: … }` だった）。
