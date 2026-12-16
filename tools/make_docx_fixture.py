#!/usr/bin/env python3
"""Build tests/fixtures/sample.docx for the docx parser test.

The fixture has a heading, formatted runs, a comment, a tracked insertion and
deletion, a list item, a hyperlink, a table and core properties. It is plain
OOXML written by this script, so the test does not need Word or python-docx.
"""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "fixtures" / "sample.docx"
OUT.parent.mkdir(parents=True, exist_ok=True)

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
REL = "http://schemas.openxmlformats.org/package/2006/relationships"
CT = "http://schemas.openxmlformats.org/package/2006/content-types"
CP = "http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
DC = "http://purl.org/dc/elements/1.1/"
DCTERMS = "http://purl.org/dc/terms/"
XSI = "http://www.w3.org/2001/XMLSchema-instance"

content_types = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="{CT}">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>
"""

package_rels = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="{REL}">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>
"""

document = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="{W}" xmlns:r="{R}">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>Circular review</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">The quick </w:t></w:r>
      <w:r><w:rPr><w:b/></w:rPr><w:t>brown</w:t></w:r>
      <w:r><w:t xml:space="preserve"> fox jumps over the lazy dog.</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">The committee said the </w:t></w:r>
      <w:commentRangeStart w:id="0"/>
      <w:r><w:t>fox</w:t></w:r>
      <w:commentRangeEnd w:id="0"/>
      <w:r><w:commentReference w:id="0"/></w:r>
      <w:r><w:t xml:space="preserve"> was quick.</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">The request was </w:t></w:r>
      <w:del w:id="1" w:author="A. Reviewer" w:date="2026-12-10T00:00:00Z">
        <w:r><w:delText>rejected</w:delText></w:r>
      </w:del>
      <w:r><w:t xml:space="preserve"> </w:t></w:r>
      <w:ins w:id="2" w:author="A. Reviewer" w:date="2026-12-10T00:00:00Z">
        <w:r><w:t>approved</w:t></w:r>
      </w:ins>
      <w:r><w:t xml:space="preserve"> by the committee.</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>
      <w:r><w:t>First item</w:t></w:r>
    </w:p>
    <w:p>
      <w:hyperlink r:id="rId1"><w:r><w:t>Example site</w:t></w:r></w:hyperlink>
    </w:p>
    <w:p>
      <w:hyperlink r:id="rId4"><w:r><w:t>Bad link</w:t></w:r></w:hyperlink>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Item</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Qty</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc>
          <w:p>
            <w:r><w:t>Paper</w:t></w:r>
            <w:ins w:id="3" w:author="A. Reviewer" w:date="2026-12-10T00:00:00Z"><w:r><w:t xml:space="preserve"> (new)</w:t></w:r></w:ins>
          </w:p>
          <w:tbl>
            <w:tr><w:tc><w:p><w:r><w:t>Nested</w:t></w:r></w:p></w:tc></w:tr>
          </w:tbl>
        </w:tc>
        <w:tc><w:p><w:r><w:t>12</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:sectPr/>
  </w:body>
</w:document>
"""

styles = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="{W}">
  <w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
</w:styles>
"""

comments = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:comments xmlns:w="{W}">
  <w:comment w:id="0" w:author="C. Editor" w:initials="CE" w:date="2026-12-10T00:00:00Z">
    <w:p><w:r><w:t>Check this word.</w:t></w:r></w:p>
  </w:comment>
</w:comments>
"""

document_rels = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="{REL}">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com/" TargetMode="External"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="javascript:alert(1)" TargetMode="External"/>
</Relationships>
"""

core = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="{CP}" xmlns:dc="{DC}" xmlns:dcterms="{DCTERMS}" xmlns:xsi="{XSI}">
  <dc:title>Circular review</dc:title>
  <dc:creator>Test Author</dc:creator>
  <dcterms:modified xsi:type="dcterms:W3CDTF">2026-12-10T00:00:00Z</dcterms:modified>
</cp:coreProperties>
"""

with ZipFile(OUT, "w", ZIP_DEFLATED) as archive:
    archive.writestr("[Content_Types].xml", content_types)
    archive.writestr("_rels/.rels", package_rels)
    archive.writestr("word/document.xml", document)
    archive.writestr("word/styles.xml", styles)
    archive.writestr("word/comments.xml", comments)
    archive.writestr("word/_rels/document.xml.rels", document_rels)
    archive.writestr("docProps/core.xml", core)

with ZipFile(OUT) as archive:
    names = archive.namelist()
    bad = archive.testzip()
if bad:
    raise SystemExit(f"bad ZIP entry: {bad}")
print(f"wrote {OUT} ({OUT.stat().st_size} bytes, {len(names)} parts)")
