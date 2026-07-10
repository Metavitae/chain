const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");

const DOCUMENTS_DIR = path.join(__dirname, "..", "data", "documents");

// Blunt keyword match on purpose - checked against the user's original
// wording, not the LLM's output. Will have false positives (e.g. "chart a
// course" as a metaphor); acceptable for v1, not worth an extra model call
// just to classify a boolean.
const DOC_KEYWORDS = /\b(pdf|as a (file|document)|send.*(file|document)|export|spreadsheet|comparison chart|chart|table|report|print(able)?|download)\b/i;

function wantsDocument(rawInput) {
  return DOC_KEYWORDS.test(rawInput || "");
}

// Renders the final answer as a PDF, fully in memory - no disk I/O to
// produce it. Deliberately shallow formatting: no markdown AST, no real
// table grid, just line-by-line heuristics good enough for headers,
// bullets, and keeping pipe-tables visually aligned via monospace.
function generatePdfBuffer(title, text) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.font("Helvetica-Bold").fontSize(18).text(title);
    doc.moveDown();
    doc.font("Helvetica").fontSize(11);

    for (const line of (text || "").split("\n")) {
      if (/^\s*#{1,2}\s+/.test(line)) {
        doc.moveDown(0.5);
        doc.font("Helvetica-Bold").fontSize(14).text(line.replace(/^\s*#{1,2}\s+/, ""));
        doc.font("Helvetica").fontSize(11);
      } else if (/^\s*[-*]\s+/.test(line)) {
        doc.text(line, { indent: 20 });
      } else if (/^\s*\|.*\|\s*$/.test(line)) {
        doc.font("Courier").fontSize(10).text(line);
        doc.font("Helvetica").fontSize(11);
      } else if (line.trim() === "") {
        doc.moveDown(0.5);
      } else {
        doc.text(line);
      }
    }

    doc.end();
  });
}

function saveDocument(id, buffer) {
  fs.mkdirSync(DOCUMENTS_DIR, { recursive: true });
  fs.writeFileSync(path.join(DOCUMENTS_DIR, `${id}.pdf`), buffer);
}

function documentPath(id) {
  return path.join(DOCUMENTS_DIR, `${id}.pdf`);
}

module.exports = { wantsDocument, generatePdfBuffer, saveDocument, documentPath };
