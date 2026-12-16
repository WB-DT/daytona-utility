# Docx reader

A small browser parser for Word `.docx` files. It reads the file in the page. No server, no upload and no dependency.

The paragraph references (`P1#a7b2`), the visible/original text split and the body/table location notes follow [pablospe/docx-editor](https://github.com/pablospe/docx-editor) (MIT). This is a browser-side reader, not a copy of that Python library. It does not edit, redline or save a document.

## Add it to an HTML page

```html
<script src="docx/docx-parse.js"></script>
<script>
  const file = document.querySelector("input[type=file]").files[0];
  const model = await DocxParse.parse(file);
  console.log(model.stats, model.paragraphs[0].ref);
</script>
```

`DocxParse.parse` takes a `File`, `Blob`, `ArrayBuffer` or `Uint8Array` and returns a Promise.

## What it reads

- Paragraphs in document order, with a stable `P<n>#<hash>` reference.
- Runs and basic format: bold, italic, underline, strike, color, size, super/subscript.
- Heading style and outline level, list level, alignment.
- Tables and their cells, with `gridSpan`.
- Comments, the paragraphs they cover and the comment text.
- Tracked insertions and deletions, with author and date.
- External hyperlinks.
- Core properties: title, creator, modified.
- Visible plain text and original text: deleted text is kept in the original, inserted text is left out.
- Table cells keep their paragraph formatting, comments and links. Nested tables are read and shown in place.

The result looks like this:

```js
{
  properties: { title, creator, modified },
  paragraphs: [{ index, ref, text, styleName, heading, list, listLevel,
                 alignment, runs, commentIds, revisions, table }],
  blocks: [{ type: "paragraph", ref } | { type: "table", index, ref }],
  tables: [{ index, ref, rows: [{ cells: [{ text, paragraphs, gridSpan }] }] }],
  comments: [{ id, author, initials, date, text, paragraphRefs }],
  revisions: [{ type, text, author, date, paragraphRef }],
  text, originalText, stats
}
```

## Limits

- Reads the document body only. Headers, footers, footnotes, endnotes, text boxes, shapes and images are not read.
- No macros, no password-protected files, no ZIP64.
- A file must be `.docx`. An old `.doc` file is refused with a clear message.
- 25 MB per file and 50 MB unpacked, to keep the page responsive.
- Needs `DecompressionStream`: current Chrome, Edge, Firefox and Safari. No Internet Explorer.
- Text only. The demo builds DOM nodes with `textContent`; it never inserts document HTML.

## Cross-check with the Python library

The linked library is Python. It is not needed by the page; it is a development check:

```
python -m pip install "docx-editor[create]"
python tools/docx_crosscheck.py
```

It writes `tests/fixtures/generated.docx` with python-docx (a full Word package) and opens both that file and `tests/fixtures/sample.docx` with `pablospe/docx-editor` 0.9.0. The visible text, paragraph references and revision count go to `test-results/docx-crosscheck.json`. The browser test reads the same two files.

## Run the demo

From the repo root:

```
python -m http.server 4413 --bind 127.0.0.1
```

Open `http://127.0.0.1:4413/docx/index.html` and choose `tests/fixtures/sample.docx`.

## Test

The fixture is generated from plain OOXML, so Word is not needed:

```
python tools/make_docx_fixture.py
python -m http.server 4413 --bind 127.0.0.1
DOCX_URL=http://127.0.0.1:4413/docx/index.html npx playwright test tests/docx-parse.spec.js --reporter=line
```

Two cases pass: the hand-built fixture and the python-docx file. The first covers a heading, bold text, a comment, a deletion, two insertions, a nested table and a safe and unsafe link. The second covers a full package made by python-docx.

## Files

- `docx-parse.js` — the parser.
- `index.html`, `demo.css`, `demo.js` — the demo reader.
- `../tests/docx-parse.spec.js` — the browser test.
- `../tools/make_docx_fixture.py` — the fixture builder.
- `../tools/docx_crosscheck.py` — the optional upstream cross-check.
- `../tests/fixtures/generated.docx` — the python-docx file used by the cross-check and the second test.
