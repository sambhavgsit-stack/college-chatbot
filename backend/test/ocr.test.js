const test = require("node:test");
const assert = require("node:assert");
process.env.JWT_SECRET = "test";

const { extract } = require("../src/ingest/extract");
const { shutdown } = require("../src/ingest/ocr");
const { noticeImage, scannedPdf } = require("./fixtures");

test.after(() => shutdown());

test("reads text from an image", async () => {
  const { pages, ocrPages } = await extract(noticeImage(["Examination begins on 12 January"]).buffer, "notice.png");
  assert.match(pages[0], /Examination begins on 12 January/);
  assert.strictEqual(ocrPages, 1);
});

test("reads a scanned PDF with OCR", async () => {
  const { pages, ocrPages } = await extract(scannedPdf(["Library closes at 8 PM"]), "scan.pdf");
  assert.match(pages[0], /Library closes at 8 PM/);
  assert.strictEqual(ocrPages, 1);
});

test("rejects a file that only pretends to be an image", async () => {
  await assert.rejects(extract(Buffer.from("not an image"), "fake.png"), /not a readable image/);
});
