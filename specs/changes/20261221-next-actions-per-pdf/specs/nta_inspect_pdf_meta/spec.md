# 差分: nta_inspect_pdf_meta（20261221-next-actions-per-pdf）

`specs/current/nta_inspect_pdf_meta/spec.md` に対する差分です。見出しの単位で置き換えます。

下の 009 は、`20261221-pdf-reader-camelcase-args`（v0.28.1）を取り込んだ後の current の 009 を元に書き換えたものです。

- `MODIFIED` の `### SPEC-…` は、current の同じ ID の節（見出しから次の `###` または `##` の手前まで）を丸ごと置き換える
- 「処理の流れ」の図の節点 `T` の文の `kind ごとの呼び出し例と read_pdf の 1 件を next_actions に付ける（009）` を `PDF ごとの呼び出し例と read_pdf の 1 件を next_actions に付ける（009）` にする。図のほかの節点は変えない
- 冒頭の「関連する Issue」の末尾に `、#172（next_actions に PDF ごとの呼び出し例を入れる）` を足す
- 「アクター」、「入力」、「できないこと」、「未決」は変えない

## MODIFIED

### SPEC-NTA-INSPECT-PDF-META-009 next_actions に PDF ごとの呼び出し例と汎用の 1 件を付ける

`attachedPdfs` が 1 件以上あるとき、`next_actions` を付ける。内容は次のとおり。

- `attachedPdfs` の PDF ごとに 1 件。順は `attachedPdfs` と同じ（SPEC-NTA-INSPECT-PDF-META-002 の `kind` の順、同じ `kind` の中では DB に入っている順）。同じ `kind` の PDF が複数あっても、それぞれに 1 件を置く
- 最後に汎用の 1 件。`action` は `read_pdf`。`example` は先頭の PDF の `url`（保存済みならそれに `path` を加える）。pdf-reader-mcp が無い環境で、使っている PDF 読み取りツールに渡すためのもの。`attachedPdfs` が 2 件以上あるときは、`reason` に、ほかの PDF も `attachedPdfs[].url`（保存済みなら `saved[].path`）に差し替えて同じように読むことを書く
- `example` は引数だけを持つ（`mcp` / `tool` は入れない）

保存していない PDF（`save` を渡さないか、保存に失敗した）の 1 件は、`action` が `pdf-reader-mcp:read_url` で、`example` は次のとおり。

| `read_strategy`          | `example`                   |
| ------------------------ | --------------------------- |
| `tables`（`comparison`） | `{ url, splitColumns: 2 }`  |
| `tables`（`attachment`） | `{ url }`                   |
| `text`                   | `{ url }`                   |
| `sample`                 | `{ url, pages: "1" }`       |

例: 「新旧対照表」と「別紙1 計算明細書」のある改正通達を `save` 無しで呼ぶと、`next_actions` の `action` は `pdf-reader-mcp:read_url`・`pdf-reader-mcp:read_url`・`read_pdf` の 3 件で、`example` は順に `{ url: "…/a.pdf", splitColumns: 2 }`・`{ url: "…/b.pdf" }`・`{ url: "…/a.pdf" }` になる（v0.28.0 では、1 件目の `example` は `{ url: "…/a.pdf", split_columns: 2 }` だった）。

例: 「別紙1」「別紙2」「別紙3」（3 件とも SPEC-NTA-INSPECT-PDF-META-004 で `comparison`）のある改正通達を `save` 無しで呼ぶと、`next_actions` の `action` は `pdf-reader-mcp:read_url` が 3 件と `read_pdf` の 4 件で、`example` は順に `{ url: "…/01.pdf", splitColumns: 2 }`・`{ url: "…/02.pdf", splitColumns: 2 }`・`{ url: "…/03.pdf", splitColumns: 2 }`・`{ url: "…/01.pdf" }` になる（v0.28.1 までは、`kind` ごとに先頭の PDF だけを使い、`pdf-reader-mcp:read_url`（01.pdf）と `read_pdf` の 2 件だった）。`save: true` で 3 件とも保存できたときは、`pdf-reader-mcp:extract_tables` が 3 件（`example` は順に 01.pdf・02.pdf・03.pdf の `{ filePath: <saved[].path> }`）と `read_pdf` の 4 件になる。

`example` の引数名は pdf-reader-mcp 0.39.0 以降のもの（camelCase）である。pdf-reader-mcp は 0.41.0 から 0.38.0 までの名前（`split_columns` など）を含む呼び出しを `INVALID_ARGUMENT` で断る。
