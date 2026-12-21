---
approved: 2026-12-22
pr: 174
implementation: required
targets: [nta_inspect_pdf_meta]
---

# 変更: `nta_inspect_pdf_meta` の `next_actions` に、添付 PDF ごとの呼び出し例を入れる

- 対象: `nta_inspect_pdf_meta` の `specs/current/nta_inspect_pdf_meta/spec.md`
- 実装の変更の補足: 下の「実装の変更」
- 状態: 取り込み済み（v0.29.0）
- 起こした日: 2026-12-21（JST）
- 起こした役: Spec Steward
- 対象 Issue: houki-nta-mcp #172
- 出発点: 2026-12-21 22:40 JST の試用（houki-nta-mcp 0.28.1 / pdf-reader-mcp 0.46.0）。改正通達 240401 の別紙 1〜3 のうち、`next_actions` が指したのは別紙 1（01.pdf）だけだった
- 差分の書き方: 見出しの単位（MODIFIED 009）。ID の無い節（「処理の流れ」の図の 1 か所、「関連する Issue」）は、差分の spec.md の冒頭の指示どおりに書き換える
- 前提: main の `ec5094d`（版 0.28.1）の上に、取り込みのブランチ `docs/20261221-publish-v0.28.0-v0.28.1-specs`（`20261215-canary-cdn-blocked` を v0.28.0、`20261221-pdf-reader-camelcase-args` を v0.28.1 として取り込んだもの）を置き、その上から切った。同じ 009 を書き換える差分が `specs/changes/` に 2 つあると `spec-ids check` が採番の衝突として止めるため、先に取り込んだ。取り込みの PR を先にマージする
- 版: 0.29.0（minor。下の「人が判断すること」3）

## なぜ変えるか

`nta_inspect_pdf_meta` の `next_actions` は、pdf-reader-mcp にそのまま渡せる呼び出し例を返す（SPEC-NTA-INSPECT-PDF-META-009・012・014）。今の 009 は「応答に含まれる `kind` ごとに 1 件（同じ `kind` の中では先頭の PDF を使う）」と決めている。

改正通達は、新旧対照表を「別紙1」「別紙2」「別紙3」のように分けて添付することが多く、3 件とも `comparison` になる（SPEC-NTA-INSPECT-PDF-META-004）。このとき `next_actions` は別紙 1 の 1 件だけを指す。`next_actions` に従って読む LLM は、別紙 2・3 を読まずに調べ終える恐れがある。`save: true` でも同じで、3 件とも `saved[]` に保存されるのに、`next_actions` は 01.pdf の `extract_tables` 1 件だけになる。

houki-research-skill の手順に「全件読む」と書く方法もあるが（Issue の選択肢 2）、Skill を使わない利用者（MCP クライアントから直接呼ぶ人、ほかの Skill）には届かない。`next_actions` が「そのまま渡せば足りる」ことを約束しているので、houki-nta-mcp の側で全件を返す。

## 今の動き（v0.28.1）

2026-12-21 JST に main `ec5094d` の `src/services/pdf-meta.ts`（`buildPdfNextActions`）を読んだ。`kind` ごとに最初の PDF を `seenByKind` に入れ、その PDF だけに `pdfReaderAction` を作る。試用で見た例（Issue #172 の表）:

| docId | attachedPdfs | `save: true` の `next_actions`（pdf-reader-mcp の分） |
| --- | --- | --- |
| 240401 | `comparison` 3 件 | 1 件（01.pdf） |
| 0024005-033 | `comparison` 2 件 | 1 件 |
| 230331 | `comparison` 3 件 | 1 件 |
| 0020006-036 | `comparison` 3 件 + `unknown` 1 件 | 2 件（`extract_tables` の 02.pdf と `summarize` の 01.pdf）。03.pdf・04.pdf は無し |

## 変えた後の動き

1. **`attachedPdfs` の PDF ごとに 1 件を置く（INSPECT-PDF-META-009、MODIFIED）。** 順は `attachedPdfs` と同じ。1 件の中身（`action` と `example` の決め方。009 の表、012、014）は変えない
2. **汎用の `read_pdf` は 1 件のまま。** `example` は先頭の PDF のまま。PDF が 2 件以上あるときは、`reason` に「ほかの PDF も `attachedPdfs[].url`（保存済みなら `saved[].path`）に差し替えて同じように読む」と書く
3. **「処理の流れ」の図の節点 `T` を「PDF ごとの呼び出し例」にする（ID の無い節）。**

## 変わる仕様 ID

| 種類     | 仕様 ID                                       |
| -------- | --------------------------------------------- |
| ADDED    | なし                                          |
| MODIFIED | SPEC-NTA-INSPECT-PDF-META-009（ID の無い節: 「処理の流れ」の図、「関連する Issue」） |
| REMOVED  | なし                                          |

ADDED 0、MODIFIED 1、REMOVED 0。

## 変わらない振る舞い

- PDF 1 件ごとの `action` と `example`（009 の表、012 の `extract_tables` / `read_text`、014 の `summarize`、011 の保存に失敗した PDF の `read_url`）
- `attachedPdfs` の順（002）と、`kind` で絞ったときの対象（006）。`kind` で 1 件に絞ったときの `next_actions` は今と同じ 2 件（006 の例のまま）
- 012・014 の例（`kind` の違う PDF が 1 件ずつなので、今と同じ件数になる）
- `saved[]`・`note`・`attachedPdfs[]` の項目
- 汎用の `read_pdf` が最後の 1 件であること、その `example`

## 互換性（0.29.0 の CHANGELOG に書くもの）

| 場面 | 0.28.1 | 0.29.0 |
| --- | --- | --- |
| 同じ `kind` の PDF が複数ある文書の `next_actions` | `kind` ごとに先頭の PDF の 1 件 | PDF ごとに 1 件 |
| `next_actions` の件数 | 含まれる `kind` の数 + 1 | `attachedPdfs` の件数 + 1 |
| `kind` の違う PDF が 1 件ずつの文書 | — | 変わらない |

`next_actions` の件数を「`kind` の数 + 1」と決め打ちしている呼び出し側は無いと見ている（houki-research-skill は件数を数えていない。下の「確かめていない点」2）。

CHANGELOG の文の案:

```markdown
### Changed

- `nta_inspect_pdf_meta` の `next_actions` に、添付 PDF ごとの呼び出し例を入れるようにしました（#172）。0.28.1 までは `kind` ごとに先頭の PDF の 1 件だけで、改正通達の別紙 1〜3 のように同じ種別の PDF が複数あると、別紙 2 以降の呼び出し例がありませんでした
  - 汎用の `read_pdf` は今までどおり最後の 1 件で、PDF が 2 件以上あるときは、ほかの PDF の URL・パスに差し替えて読むよう `reason` に書きます
```

## 呼び出し例への影響

- houki-research-skill: 鉄則 3 の手順 3（添付 PDF の読み方）に「`next_actions` の pdf-reader-mcp の呼び出しを全件行う」と書くかは Skill の側で決める（houki-research-skill #39 の整理と合わせられる）。0.28.1 以前の nta を使う利用者向けに、「`attachedPdfs[]` が複数あるときは `example` の `filePath` / `url` を差し替えて全件読む」と書いておく案もある
- houki-hub `site/docs/specs/houki-nta/nta_inspect_pdf_meta.md` は `specs/current/` から作るページで、取り込みの後に hub の側で作り直す

## 実装 PR で直す文書

| #   | 場所 | 直すこと |
| --- | --- | --- |
| 1   | CHANGELOG 0.29.0 | 上の「互換性」の文 |
| 2   | `docs/PHASE4-PDF.md` の `next_actions` の方針（`kind` ごとに 1 件と書いている箇所があれば） | PDF ごとに 1 件にする |
| 3   | `docs/PHASE4-PDF-FIXTURES.md` 155 行「含まれる kind ごとに 1 件ずつ example を出す」 | PDF ごとに 1 件にする（その時点の記録として残すなら、注記を足す） |
| 4   | houki-hub の生成ページ（別の PR） | 取り込みの後に作り直す |

README の「添付 PDF の読み方を返し、読み手は固定しない」の箇条と tools/list の `description` は「pdf-reader-mcp の呼び出し例」としか書いておらず、件数に触れていないので直さない。

## 実装の変更

- `src/services/pdf-meta.ts`:
  - `buildPdfNextActions` で `seenByKind` による代表の選び方をやめ、`pdfs` の各要素に `pdfReaderAction` を作る。順は、呼び出し側（`handleNtaInspectPdfMeta`）が渡す `attachedPdfs` の順（002 で `kind` の順に並べた後）のまま。関数の中で並べ直すかは Coder が決める（今は `KIND_PRIORITY` で並べ直している。`attachedPdfs` と順が食い違わないこと）
  - 汎用の `read_pdf` の `reason` に、PDF が 2 件以上のときの文を足す
  - JSDoc の方針の 1 行目（「含まれる kind ごとに 1 件（同 kind 内は先頭の PDF）」）を直す
- 受入テスト（Test Designer）:
  - `src/services/pdf-meta.test.ts` の「同 kind 内では最初に出現した PDF が代表になり、出力は kind 優先度順」を、PDF ごとに 1 件になる期待に直す
  - 新しいテスト: `comparison` 3 件の文書で、保存しない場合と `save: true` の場合の両方について、pdf-reader-mcp の分が 3 件で、`example` の `url` / `filePath` が `attachedPdfs` / `saved[]` と同じ順に並ぶこと。`kind` の混ざった文書（`comparison` 3 件 + `unknown` 1 件）で 4 件 + `read_pdf` になること。`describe` に 009 の ID を入れる
  - `read_pdf` の `reason` の文を確かめるかは Test Designer が決める

## publish の前の確認

1. 受入テストが `npm test` で通り、`npm run check` が通る。作業コピーで `npm run build` する
2. shuji の Mac で、`nta_inspect_pdf_meta { docType: "kaisei", docId: "240401", save: true }` を呼び、`next_actions` の `pdf-reader-mcp:extract_tables` が 3 件（01・02・03.pdf）になること、それぞれをそのまま pdf-reader-mcp に渡して読めることを確かめる
3. 結果を実装 PR の本文に書く

## 取り込みのとき（Publisher）

- MODIFIED の 009 を、`specs/current/nta_inspect_pdf_meta/spec.md` の同じ ID の節と丸ごと置き換える。差分の spec.md の冒頭の指示どおりに、「処理の流れ」の図の 1 か所と「関連する Issue」を書き換える
- current の spec.md の front matter と本文には、この差分の承認を書き足さない（AGENTS.md の「承認の記録」）
- この差分のフォルダーを `specs/releases/v0.29.0/20261221-next-actions-per-pdf/` へ移し（`git mv`）、この proposal.md の「状態」を「取り込み済み（v0.29.0）」にする
- 移した後、`npx spec-ids check` と `npx spec-ids pr-scope` が通ること、`npx spec-ids history nta_inspect_pdf_meta` にこの差分が v0.29.0 で出ることを確かめる

## 人が判断すること

1. **どこで直すか。** 案は (A) houki-nta-mcp で PDF ごとに `next_actions` を返す / (B) houki-nta-mcp の `reason` に「ほかの PDF は差し替えて読む」と書くだけ / (C) houki-research-skill の手順だけで扱う。B は `reason` を読まない呼び出し側で今と同じことが起きる。C は Skill を使わない利用者に届かない。**決定: A**（2026-12-21 23:19 JST、shuji。A でも、`read_pdf` の `reason` には B の文を入れる）
2. **件数の上限。** 案は (A) 上限を設けない / (B) 上限を設け（例: 10 件）、超えた分は `note` に「残りは attachedPdfs[] を見て読む」と書く。添付 PDF の多い文書でどこまで件数が増えるかは、まだ測っていない（下の「確かめていない点」1）。**決定: A**（2026-12-21 23:49 JST、shuji）。測って 20 件を超える文書があれば B を別の差分にする
3. **版。** 案は (A) 0.29.0（minor。009 の「`kind` ごとに 1 件」という決めごとが変わり、`next_actions` の件数が増える） / (B) 0.28.2（patch。1 件ごとの形は変わらず、足りなかった分を足すだけ）。**決定: A**（2026-12-21 23:49 JST、shuji）
4. **承認日と PR 番号。** この proposal.md の front matter の `approved:`（`YYYY-MM-DD`、JST）と `pr:`（`#` を付けない番号）を、shuji がマージの前にこのブランチで書く

## 確かめた値

| 何を | 結果 | いつ・どうやって | 使った仕様 ID |
| --- | --- | --- | --- |
| 起点 | main `ec5094d`（0.28.1）と、その上の取り込みのブランチ | 2026-12-21 JST、GitHub から clone。取り込みの後に `npx spec-ids check` が通ることを確かめた | — |
| 今の代表の選び方 | `buildPdfNextActions` が `kind` ごとに最初の PDF だけを `seenByKind` に入れる | 同上、`src/services/pdf-meta.ts` | 009 |
| 呼び出し側 | `handleNtaInspectPdfMeta` が `kind` で絞った後の PDF（`filtered`）を渡す。`buildPdfNextActions` を使うのはここだけ | 同上、`src/tools/handlers.ts`、`grep -rn buildPdfNextActions src` | 006・009 |
| 試用の結果 | Issue #172 の表のとおり | 2026-12-21 22:40 JST、houki-nta-mcp 0.28.1 / pdf-reader-mcp 0.46.0 | 009 |

## 確かめていない点

1. 添付 PDF の最も多い文書の件数。shuji の Mac の DB で `SELECT doc_type, doc_id, json_array_length(attached_pdfs_json) AS n FROM document ORDER BY n DESC LIMIT 10;` を流すと分かる（上の「人が判断すること」2）
2. `next_actions` の件数を前提にしている呼び出し側が無いこと。houki-research-skill の文書は件数を書いていないと見ているが、grep はしていない
