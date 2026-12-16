/*
 * docx-parse.js — read a Word .docx file in the browser, with no server and no dependency.
 *
 * The paragraph reference idea (P1#a7b2), the visible/original text split and the
 * body/table location notes follow pablospe/docx-editor (MIT,
 * https://github.com/pablospe/docx-editor). This file is a browser-side parser,
 * not a copy of that Python library: it does not edit, redline or save documents.
 *
 * Usage:
 *   <script src="docx/docx-parse.js"></script>
 *   const model = await DocxParse.parse(file);
 *
 * Limit: document body only. Headers, footers, footnotes, text boxes, shapes,
 * images and macros are not read. A .docx file is a ZIP package; the browser
 * must support DecompressionStream (current Chrome, Edge, Firefox and Safari).
 */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DocxParse = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var VERSION = "1.0.0";
  var W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  var R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  var MAX_BYTES = 25 * 1024 * 1024;
  var MAX_TOTAL = 50 * 1024 * 1024;

  function fail(message) {
    throw new Error(message);
  }

  function u16(view, offset) {
    return view.getUint16(offset, true);
  }

  function u32(view, offset) {
    return view.getUint32(offset, true);
  }

  function decode(bytes) {
    return new TextDecoder("utf-8").decode(bytes);
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === "undefined") {
      fail("This browser cannot unpack a .docx file. Use a current browser.");
    }
    try {
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (error) {
      fail("The file is damaged, or it uses a compression this page cannot read.");
    }
  }

  // Read the ZIP central directory. Word stores the XML parts as ZIP entries.
  async function unzip(input) {
    var bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 22) fail("This is not a .docx file. The file is too small.");
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      fail("This is an old .doc file. Save it as .docx first.");
    }
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var eocd = -1;
    var stop = Math.max(0, bytes.length - 65557);
    for (var i = bytes.length - 22; i >= stop; i -= 1) {
      if (u32(view, i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) fail("This is not a .docx file. A .docx file is a ZIP package.");

    var count = u16(view, eocd + 10);
    var cdOffset = u32(view, eocd + 16);
    if (!count) fail("This .docx file is empty.");
    if (count > 500) fail("This .docx file has too many parts.");

    var entries = {};
    var total = 0;
    var at = cdOffset;
    for (var n = 0; n < count; n += 1) {
      if (at + 46 > bytes.length || u32(view, at) !== 0x02014b50) {
        fail("The .docx file has a damaged ZIP index.");
      }
      var method = u16(view, at + 10);
      var compressed = u32(view, at + 20);
      var uncompressed = u32(view, at + 24);
      var nameLength = u16(view, at + 28);
      var extraLength = u16(view, at + 30);
      var commentLength = u16(view, at + 32);
      var local = u32(view, at + 42);
      var name = decode(bytes.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, "/");
      if (uncompressed === 0xffffffff || compressed === 0xffffffff) {
        fail("This .docx file uses ZIP64, which this page does not read.");
      }
      if (uncompressed > MAX_BYTES) fail("One part of this .docx file is over 25 MB.");
      total += uncompressed;
      if (total > MAX_TOTAL) fail("This .docx file is over 50 MB when unpacked.");
      if (local + 30 > bytes.length || u32(view, local) !== 0x04034b50) {
        fail("The .docx file has a damaged ZIP entry.");
      }
      var localName = u16(view, local + 26);
      var localExtra = u16(view, local + 28);
      var start = local + 30 + localName + localExtra;
      if (start + compressed > bytes.length) fail("The .docx file is cut short.");
      entries[name] = {
        method: method,
        data: bytes.subarray(start, start + compressed),
      };
      at += 46 + nameLength + extraLength + commentLength;
    }

    function find(name) {
      var wanted = name.toLowerCase();
      var keys = Object.keys(entries);
      for (var k = 0; k < keys.length; k += 1) {
        if (keys[k].toLowerCase() === wanted) return entries[keys[k]];
      }
      return null;
    }

    return {
      text: async function (name) {
        var entry = find(name);
        if (!entry) return null;
        if (entry.method !== 0 && entry.method !== 8) {
          fail("This .docx file uses an unsupported compression method.");
        }
        var raw = entry.method === 0 ? entry.data : await inflateRaw(entry.data);
        if (raw.length > MAX_BYTES) fail("One part of this .docx file is over 25 MB.");
        return decode(raw);
      },
    };
  }

  function parseXml(text, label) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
      fail("The .docx file contains a DTD, which this reader does not accept.");
    }
    var doc = new DOMParser().parseFromString(text, "application/xml");
    var error = doc.getElementsByTagNameNS("*", "parsererror");
    if (error.length || (doc.documentElement && doc.documentElement.localName === "parsererror")) {
      fail("The .docx file has damaged XML in " + label + ".");
    }
    return doc;
  }

  function childElements(node) {
    var out = [];
    if (!node) return out;
    for (var item = node.firstChild; item; item = item.nextSibling) {
      if (item.nodeType === 1) out.push(item);
    }
    return out;
  }

  function firstChild(node, name) {
    if (!node) return null;
    for (var item = node.firstChild; item; item = item.nextSibling) {
      if (item.nodeType === 1 && item.localName === name) return item;
    }
    return null;
  }

  function attr(node, name) {
    if (!node) return "";
    return node.getAttributeNS(W, name) || node.getAttribute("w:" + name) || "";
  }

  function relId(node) {
    if (!node) return "";
    return node.getAttributeNS(R, "id") || node.getAttribute("r:id") || "";
  }

  function isOn(node) {
    if (!node) return false;
    var value = attr(node, "val").toLowerCase();
    return value !== "0" && value !== "false" && value !== "off";
  }

  function headingLevel(styleId, styleName, outline) {
    if (outline !== "") {
      var n = Number(outline);
      if (!isNaN(n)) return n + 1;
    }
    var value = String(styleName || styleId || "").toLowerCase();
    var match = value.match(/heading\s*([1-9])/) || value.match(/^h([1-9])$/);
    if (match) return Number(match[1]);
    if (value === "title") return 1;
    return 0;
  }

  // Text of a node. visible=true leaves out deleted text. Text boxes, shapes and
  // images are skipped, as the upstream library does.
  function collectText(node, original) {
    var out = "";
    function walk(element) {
      for (var item = element.firstChild; item; item = item.nextSibling) {
        if (item.nodeType !== 1) continue;
        var name = item.localName;
        if (name === "drawing" || name === "pict" || name === "object") continue;
        if (!original && (name === "del" || name === "moveFrom")) continue;
        if (original && (name === "ins" || name === "moveTo")) continue;
        if (name === "t" || name === "delText") {
          out += item.textContent;
        } else if (name === "tab") {
          out += "\t";
        } else if (name === "br" || name === "cr") {
          out += "\n";
        } else if (name === "noBreakHyphen") {
          out += "-";
        } else if (name === "softHyphen") {
          out += "\u00ad";
        } else if (name !== "instrText" && name !== "rPr" && name !== "pPr") {
          walk(item);
        }
      }
    }
    walk(node);
    return out;
  }

  function parseStyles(xml) {
    var styles = {};
    if (!xml) return styles;
    var doc = parseXml(xml, "word/styles.xml");
    var list = doc.getElementsByTagNameNS(W, "style");
    for (var i = 0; i < list.length; i += 1) {
      var id = attr(list[i], "styleId");
      var nameNode = firstChild(list[i], "name");
      if (id) styles[id] = attr(nameNode, "val") || id;
    }
    return styles;
  }

  function parseComments(xml) {
    var comments = [];
    if (!xml) return comments;
    var doc = parseXml(xml, "word/comments.xml");
    var list = doc.getElementsByTagNameNS(W, "comment");
    for (var i = 0; i < list.length; i += 1) {
      var paragraphs = list[i].getElementsByTagNameNS(W, "p");
      var parts = [];
      for (var p = 0; p < paragraphs.length; p += 1) {
        var text = collectText(paragraphs[p], false).trim();
        if (text) parts.push(text);
      }
      comments.push({
        id: attr(list[i], "id"),
        author: attr(list[i], "author"),
        initials: attr(list[i], "initials"),
        date: attr(list[i], "date"),
        text: parts.join("\n"),
        paragraphRefs: [],
      });
    }
    return comments;
  }

  function parseRels(xml) {
    var rels = {};
    if (!xml) return rels;
    var doc = parseXml(xml, "word/_rels/document.xml.rels");
    var list = doc.getElementsByTagNameNS("*", "Relationship");
    for (var i = 0; i < list.length; i += 1) {
      var id = list[i].getAttribute("Id");
      if (!id) continue;
      rels[id] = {
        target: list[i].getAttribute("Target") || "",
        external: (list[i].getAttribute("TargetMode") || "") === "External",
      };
    }
    return rels;
  }

  function parseCore(xml) {
    var props = {};
    if (!xml) return props;
    var doc = parseXml(xml, "docProps/core.xml");
    ["title", "creator", "modified"].forEach(function (name) {
      var list = doc.getElementsByTagNameNS("*", name);
      if (list.length) props[name] = list[0].textContent;
    });
    return props;
  }

  function parseRunProps(rPr) {
    var out = {};
    if (!rPr) return out;
    if (isOn(firstChild(rPr, "b"))) out.bold = true;
    if (isOn(firstChild(rPr, "i"))) out.italic = true;
    var underline = firstChild(rPr, "u");
    if (underline && attr(underline, "val") !== "none") out.underline = true;
    if (isOn(firstChild(rPr, "strike")) || isOn(firstChild(rPr, "dstrike"))) out.strike = true;
    var color = attr(firstChild(rPr, "color"), "val");
    if (color && color.toLowerCase() !== "auto") out.color = "#" + color.replace("#", "");
    var size = attr(firstChild(rPr, "sz"), "val");
    if (size && !isNaN(Number(size))) out.size = Number(size) / 2;
    var align = attr(firstChild(rPr, "vertAlign"), "val");
    if (align) out.vertical = align;
    var style = attr(firstChild(rPr, "rStyle"), "val");
    if (style) out.style = style;
    return out;
  }

  function hash4(text) {
    var hash = 0x811c9dc5;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return ("00000000" + hash.toString(16)).slice(-8).slice(0, 4);
  }

  function cleanParagraph(text) {
    return text.replace(/\u00a0/g, " ").replace(/[ \t]+$/g, "");
  }

  function createState(styles, comments, rels) {
    return {
      styles: styles,
      comments: comments,
      rels: rels,
      paragraphs: [],
      byRef: {},
      blocks: [],
      tables: [],
      revisions: [],
      openComments: [],
    };
  }

  function parseParagraph(paragraph, state, context) {
    var index = state.paragraphs.length + 1;
    var pPr = firstChild(paragraph, "pPr");
    var styleId = "";
    var outline = "";
    var list = false;
    var listLevel = 0;
    var alignment = "";
    if (pPr) {
      styleId = attr(firstChild(pPr, "pStyle"), "val");
      outline = attr(firstChild(pPr, "outlineLvl"), "val");
      alignment = attr(firstChild(pPr, "jc"), "val");
      var numbering = firstChild(pPr, "numPr");
      if (numbering) {
        list = true;
        var level = attr(firstChild(numbering, "ilvl"), "val");
        if (level !== "" && !isNaN(Number(level))) listLevel = Number(level);
      }
    }
    var styleName = state.styles[styleId] || styleId;
    var heading = headingLevel(styleId, styleName, outline);
    var runs = [];
    var revisions = [];
    var commentIds = [];
    function addComment(id) {
      if (id && commentIds.indexOf(id) < 0) commentIds.push(id);
    }

    function walk(node, options) {
      var children = childElements(node);
      for (var i = 0; i < children.length; i += 1) {
        var item = children[i];
        var name = item.localName;
        if (name === "pPr") continue;
        if (name === "r") {
          parseRun(item, options, runs, revisions, addComment);
          continue;
        }
        if (name === "commentRangeStart") {
          var startId = attr(item, "id");
          if (startId && state.openComments.indexOf(startId) < 0) state.openComments.push(startId);
          continue;
        }
        if (name === "commentRangeEnd") {
          var endId = attr(item, "id");
          var at = state.openComments.lastIndexOf(endId);
          if (at >= 0) state.openComments.splice(at, 1);
          addComment(endId);
          continue;
        }
        if (name === "commentReference") {
          addComment(attr(item, "id"));
          continue;
        }
        if (name === "ins") {
          walk(item, {
            revision: { type: "insert", author: attr(item, "author"), date: attr(item, "date") },
            inserted: true,
            href: options.href,
          });
          continue;
        }
        if (name === "del" || name === "moveFrom") {
          var deletedText = collectText(item, true);
          if (deletedText) {
            revisions.push({
              type: "delete",
              text: deletedText,
              author: attr(item, "author"),
              date: attr(item, "date"),
            });
          }
          continue;
        }
        if (name === "moveTo") {
          walk(item, {
            revision: { type: "insert", author: attr(item, "author"), date: attr(item, "date") },
            inserted: true,
            href: options.href,
          });
          continue;
        }
        if (name === "hyperlink") {
          var rid = relId(item);
          var rel = state.rels[rid];
          var anchor = attr(item, "anchor");
          var href = "";
          if (rel && rel.external) href = rel.target;
          else if (anchor) href = "#" + anchor;
          walk(item, { href: href, revision: options.revision, inserted: options.inserted });
          continue;
        }
        if (name === "sdt") {
          var content = firstChild(item, "sdtContent");
          if (content) walk(content, options);
          continue;
        }
        if (name === "fldSimple" || name === "smartTag" || name === "customXml" || name === "sdtContent") {
          walk(item, options);
          continue;
        }
        if (name === "drawing" || name === "pict" || name === "object" || name === "proofErr" || name === "bookmarkStart" || name === "bookmarkEnd") {
          continue;
        }
        walk(item, options);
      }
    }

    walk(paragraph, {});

    state.openComments.forEach(addComment);

    var text = cleanParagraph(collectText(paragraph, false));
    var originalText = cleanParagraph(collectText(paragraph, true));
    if (!runs.length && text) runs.push({ text: text });
    var ref = "P" + index + "#" + hash4(text);
    var entry = {
      index: index,
      ref: ref,
      text: text,
      originalText: originalText,
      styleId: styleId,
      styleName: styleName,
      heading: heading,
      list: list,
      listLevel: listLevel,
      alignment: alignment,
      runs: runs,
      commentIds: commentIds,
      revisions: [],
      table: context && context.inTable
        ? { index: context.table, ref: "T" + context.table, row: context.row, cell: context.cell }
        : null,
    };
    revisions.forEach(function (revision) {
      revision.paragraphRef = ref;
      entry.revisions.push(revision);
      state.revisions.push(revision);
    });
    state.comments.forEach(function (comment) {
      if (commentIds.indexOf(comment.id) >= 0) comment.paragraphRefs.push(ref);
    });
    state.paragraphs.push(entry);
    state.byRef[ref] = entry;
    return ref;
  }

  function parseRun(run, options, runs, revisions, addComment) {
    var text = collectText(run, false);
    var rPr = firstChild(run, "rPr");
    var props = parseRunProps(rPr);
    if (props.href === undefined && options.href) props.href = options.href;
    var markers = run.getElementsByTagNameNS(W, "commentReference");
    for (var m = 0; m < markers.length; m += 1) addComment(attr(markers[m], "id"));
    if (!text) return;
    var entry = { text: text };
    ["bold", "italic", "underline", "strike", "color", "size", "vertical", "style", "href"].forEach(function (key) {
      if (props[key] !== undefined) entry[key] = props[key];
    });
    if (options.inserted) {
      entry.inserted = true;
      entry.author = options.revision ? options.revision.author : "";
      entry.date = options.revision ? options.revision.date : "";
      revisions.push({
        type: "insert",
        text: text,
        author: options.revision ? options.revision.author : "",
        date: options.revision ? options.revision.date : "",
      });
    }
    runs.push(entry);
  }

  function parseTable(table, state) {
    var index = state.tables.length + 1;
    var result = { index: index, ref: "T" + index, rows: [] };
    state.tables.push(result);
    var rows = childElements(table).filter(function (item) {
      return item.localName === "tr";
    });
    for (var r = 0; r < rows.length; r += 1) {
      var cells = childElements(rows[r]).filter(function (item) {
        return item.localName === "tc";
      });
      var row = { cells: [] };
      for (var c = 0; c < cells.length; c += 1) {
        var cellPr = firstChild(cells[c], "tcPr");
        var span = 1;
        if (cellPr) {
          var gridSpan = attr(firstChild(cellPr, "gridSpan"), "val");
          if (gridSpan && !isNaN(Number(gridSpan))) span = Number(gridSpan);
        }
        var refs = [];
        var nestedTables = [];
        parseBlocks(cells[c], state, { inTable: true, table: index, row: r + 1, cell: c + 1 }, refs, nestedTables);
        var text = refs.map(function (ref) {
          return state.byRef[ref] ? state.byRef[ref].text : "";
        }).join("\n");
        var nestedText = nestedTables.map(function (tableIndex) {
          var nested = state.tables[tableIndex - 1];
          return nested ? nested.rows.map(function (nestedRow) {
            return nestedRow.cells.map(function (nestedCell) {
              return nestedCell.text;
            }).join(" | ");
          }).join("\n") : "";
        }).filter(Boolean).join("\n");
        if (nestedText) text = text ? text + "\n" + nestedText : nestedText;
        row.cells.push({ text: text, paragraphs: refs, tables: nestedTables, gridSpan: span });
      }
      result.rows.push(row);
    }
    return result;
  }

  function parseBlocks(root, state, context, cellRefs, cellTables) {
    var children = childElements(root);
    for (var i = 0; i < children.length; i += 1) {
      var item = children[i];
      var name = item.localName;
      if (name === "p") {
        var ref = parseParagraph(item, state, context || {});
        if (cellRefs) cellRefs.push(ref);
        else if (!context || !context.inTable) state.blocks.push({ type: "paragraph", ref: ref });
        continue;
      }
      if (name === "tbl") {
        var table = parseTable(item, state);
        if (cellTables) cellTables.push(table.index);
        if (!context || !context.inTable) state.blocks.push({ type: "table", index: table.index, ref: table.ref });
        continue;
      }
      if (name === "sdt") {
        var content = firstChild(item, "sdtContent");
        if (content) parseBlocks(content, state, context, cellRefs, cellTables);
        continue;
      }
      if (name === "customXml" || name === "smartTag" || name === "ins" || name === "moveTo") {
        parseBlocks(item, state, context, cellRefs, cellTables);
      }
    }
  }

  async function toBytes(input) {
    if (!input) fail("Choose a .docx file first.");
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (typeof input.arrayBuffer === "function") return new Uint8Array(await input.arrayBuffer());
    fail("The parser needs a File, a Blob, an ArrayBuffer or a Uint8Array.");
  }

  async function parse(input) {
    var bytes = await toBytes(input);
    if (bytes.length > MAX_BYTES) fail("This file is over 25 MB. Use a smaller document.");
    var zip = await unzip(bytes);
    var documentXml = await zip.text("word/document.xml");
    if (!documentXml) fail("This .docx file has no word/document.xml part.");
    var styles = parseStyles(await zip.text("word/styles.xml"));
    var comments = parseComments(await zip.text("word/comments.xml"));
    var rels = parseRels(await zip.text("word/_rels/document.xml.rels"));
    var properties = parseCore(await zip.text("docProps/core.xml"));
    var doc = parseXml(documentXml, "word/document.xml");
    var body = doc.getElementsByTagNameNS(W, "body")[0];
    if (!body) fail("This .docx file has no document body.");

    var state = createState(styles, comments, rels);
    parseBlocks(body, state, { inTable: false }, null, null);

    var text = state.paragraphs.map(function (paragraph) {
      return paragraph.text;
    }).join("\n");
    var originalText = state.paragraphs.map(function (paragraph) {
      return paragraph.originalText;
    }).join("\n");

    return {
      version: VERSION,
      properties: properties,
      paragraphs: state.paragraphs,
      blocks: state.blocks,
      tables: state.tables,
      comments: state.comments,
      revisions: state.revisions,
      text: text,
      originalText: originalText,
      stats: {
        paragraphs: state.paragraphs.length,
        tables: state.tables.length,
        comments: state.comments.length,
        revisions: state.revisions.length,
        headings: state.paragraphs.filter(function (paragraph) {
          return paragraph.heading > 0;
        }).length,
        words: text.trim() ? text.trim().split(/\s+/).length : 0,
      },
    };
  }

  return {
    version: VERSION,
    parse: parse,
  };
});
