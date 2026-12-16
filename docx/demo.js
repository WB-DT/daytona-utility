(function () {
  "use strict";

  var input = document.getElementById("file");
  var drop = document.getElementById("drop");
  var status = document.getElementById("status");
  var error = document.getElementById("error");
  var result = document.getElementById("result");
  var summary = document.getElementById("summary");
  var outline = document.getElementById("outline");
  var comments = document.getElementById("comments");
  var revisions = document.getElementById("revisions");
  var documentView = document.getElementById("document");
  var plain = document.getElementById("plain");
  var original = document.getElementById("original");

  var model = null;
  var byRef = {};

  function text(tag, value, className) {
    var node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function chip(count, label) {
    var node = text("span", "", "chip");
    node.appendChild(text("b", String(count)));
    node.appendChild(document.createTextNode(" " + label));
    return node;
  }

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
    result.hidden = true;
    status.textContent = "No file loaded.";
  }

  function safeColor(value) {
    return /^#[0-9a-f]{3,8}$/i.test(value || "") ? value : "";
  }

  // A document link must not become javascript: or data: when it is clicked.
  function safeHref(value) {
    if (!value) return "";
    if (value.charAt(0) === "#") return value;
    try {
      var url = new URL(value, window.location.href);
      return ["http:", "https:", "mailto:", "tel:"].indexOf(url.protocol) >= 0 ? value : "";
    } catch (error) {
      return "";
    }
  }

  function appendRun(parent, run) {
    var span = text("span", run.text);
    if (run.bold) span.style.fontWeight = "700";
    if (run.italic) span.style.fontStyle = "italic";
    if (run.underline) span.style.textDecoration = "underline";
    if (run.strike) span.style.textDecoration = "line-through";
    if (run.color && safeColor(run.color)) span.style.color = safeColor(run.color);
    if (run.size) {
      var size = Math.max(8, Math.min(40, Number(run.size) || 0));
      if (size) span.style.fontSize = size + "px";
    }
    if (run.vertical === "superscript") span.style.verticalAlign = "super";
    if (run.vertical === "subscript") span.style.verticalAlign = "sub";
    if (run.inserted) {
      span.className = "ins";
      span.title = "Inserted" + (run.author ? " by " + run.author : "");
    }

    var href = safeHref(run.href);
    if (href) {
      var link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.appendChild(span);
      parent.appendChild(link);
    } else {
      parent.appendChild(span);
    }
  }

  function renderParagraph(paragraph, inCell) {
    var tag = !inCell && paragraph.heading ? "h" + Math.min(4, paragraph.heading + 1) : "p";
    var node = document.createElement(tag);
    node.className = inCell ? "doc-p cell-p" : paragraph.heading ? "doc-p doc-h" : "doc-p";
    node.id = "p-" + paragraph.ref.replace(/[^a-z0-9_-]/gi, "-");
    node.dataset.ref = paragraph.ref;
    if (paragraph.list) {
      node.classList.add("list-item");
      node.style.paddingLeft = 20 + paragraph.listLevel * 18 + "px";
      node.appendChild(text("span", "\u2022", "bullet"));
    }

    paragraph.runs.forEach(function (run) {
      appendRun(node, run);
    });

    paragraph.commentIds.forEach(function (id) {
      var comment = model.comments.filter(function (item) {
        return item.id === id;
      })[0];
      if (!comment) return;
      var mark = text("sup", "[" + (model.comments.indexOf(comment) + 1) + "]", "comment-mark");
      mark.title = comment.author + ": " + comment.text;
      node.appendChild(mark);
    });

    return node;
  }

  function renderTable(table, nested) {
    var wrap = text("div", "", nested ? "table-wrap nested-table" : "table-wrap");
    var figure = document.createElement("figure");
    figure.style.margin = "0";
    var tableNode = document.createElement("table");
    var caption = text("caption", (nested ? "Nested table " : "Table ") + table.index);
    tableNode.appendChild(caption);

    table.rows.forEach(function (row) {
      var tr = document.createElement("tr");
      row.cells.forEach(function (cell) {
        var td = document.createElement("td");
        if (cell.gridSpan > 1) td.colSpan = cell.gridSpan;
        cell.paragraphs.forEach(function (ref) {
          var paragraph = byRef[ref];
          if (paragraph) td.appendChild(renderParagraph(paragraph, true));
        });
        (cell.tables || []).forEach(function (index) {
          var nestedTable = model.tables.filter(function (item) {
            return item.index === index;
          })[0];
          if (nestedTable) td.appendChild(renderTable(nestedTable, true));
        });
        if (!td.firstChild) td.textContent = cell.text;
        tr.appendChild(td);
      });
      tableNode.appendChild(tr);
    });

    figure.appendChild(tableNode);
    wrap.appendChild(figure);
    return wrap;
  }

  function renderOutline() {
    outline.replaceChildren();
    var headings = model.paragraphs.filter(function (paragraph) {
      return paragraph.heading > 0;
    });
    if (!headings.length) {
      outline.appendChild(text("p", "No headings in this file.", "muted"));
      return;
    }
    headings.forEach(function (paragraph) {
      var link = text("a", paragraph.text || "(empty heading)", "level-" + Math.min(4, paragraph.heading));
      link.href = "#p-" + paragraph.ref.replace(/[^a-z0-9_-]/gi, "-");
      outline.appendChild(link);
    });
  }

  function renderComments() {
    comments.replaceChildren();
    if (!model.comments.length) {
      comments.appendChild(text("p", "No comments.", "muted"));
      return;
    }
    model.comments.forEach(function (comment, index) {
      var card = text("article", "", "note");
      card.appendChild(text("span", "[" + (index + 1) + "] " + (comment.author || "Unknown"), "who"));
      card.appendChild(text("p", comment.text));
      if (comment.paragraphRefs.length) {
        card.appendChild(text("p", comment.paragraphRefs.join(", "), "muted"));
      }
      comments.appendChild(card);
    });
  }

  function renderRevisions() {
    revisions.replaceChildren();
    if (!model.revisions.length) {
      revisions.appendChild(text("p", "No tracked changes.", "muted"));
      return;
    }
    model.revisions.forEach(function (revision) {
      var card = text("article", "", "rev " + (revision.type === "delete" ? "is-delete" : "is-insert"));
      card.appendChild(text("span", revision.type === "delete" ? "Deleted" : "Inserted", "who"));
      card.appendChild(text("p", revision.text, "text " + (revision.type === "delete" ? "is-delete" : "is-insert")));
      if (revision.author) card.appendChild(text("p", revision.author, "muted"));
      revisions.appendChild(card);
    });
  }

  function renderDocument() {
    documentView.replaceChildren();
    model.blocks.forEach(function (block) {
      if (block.type === "table") {
        var table = model.tables.filter(function (item) {
          return item.index === block.index;
        })[0];
        if (table) documentView.appendChild(renderTable(table));
        return;
      }
      var paragraph = byRef[block.ref];
      if (paragraph) documentView.appendChild(renderParagraph(paragraph));
    });
  }

  function render(next) {
    model = next;
    byRef = {};
    model.paragraphs.forEach(function (paragraph) {
      byRef[paragraph.ref] = paragraph;
    });

    function plural(count, one, many) {
      return count === 1 ? one : many;
    }

    summary.replaceChildren(
      chip(model.stats.paragraphs, plural(model.stats.paragraphs, "paragraph", "paragraphs")),
      chip(model.stats.tables, plural(model.stats.tables, "table", "tables")),
      chip(model.stats.comments, plural(model.stats.comments, "comment", "comments")),
      chip(model.stats.revisions, plural(model.stats.revisions, "tracked change", "tracked changes")),
      chip(model.stats.words, plural(model.stats.words, "word", "words"))
    );

    renderOutline();
    renderComments();
    renderRevisions();
    renderDocument();
    plain.textContent = model.text;
    original.textContent = model.originalText;
    error.hidden = true;
    result.hidden = false;
  }

  async function load(file) {
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      showError("Choose a .docx file. An old .doc file will not open here.");
      return;
    }
    status.textContent = "Reading " + file.name + "\u2026";
    error.hidden = true;
    try {
      var parsed = await window.DocxParse.parse(file);
      render(parsed);
      status.textContent = file.name + " \u00b7 " + Math.round(file.size / 1024) + " KB";
    } catch (problem) {
      showError(problem && problem.message ? problem.message : "The file could not be read.");
    }
  }

  input.addEventListener("change", function () {
    load(input.files && input.files[0]);
  });

  ["dragenter", "dragover"].forEach(function (name) {
    drop.addEventListener(name, function (event) {
      event.preventDefault();
      drop.classList.add("is-over");
    });
  });

  ["dragleave", "drop"].forEach(function (name) {
    drop.addEventListener(name, function (event) {
      event.preventDefault();
      drop.classList.remove("is-over");
    });
  });

  drop.addEventListener("drop", function (event) {
    var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    load(file);
  });
})();
