import { test } from "node:test";
import assert from "node:assert/strict";
import { detectFile, safeFileName, DOCX_MIME } from "./detect";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new TextEncoder().encode(s);

test("PDF is recognised by its header, whatever it is called", () => {
  assert.deepEqual(detectFile(ascii("%PDF-1.7 ..."), "notes.txt"), { kind: "pdf", mime: "application/pdf" });
});

test("images are recognised by their signatures", () => {
  assert.equal(detectFile(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0), "a.png")?.mime, "image/png");
  assert.equal(detectFile(bytes(0xff, 0xd8, 0xff, 0xe0), "a.jpg")?.mime, "image/jpeg");
  assert.equal(detectFile(ascii("GIF89a"), "a.gif")?.mime, "image/gif");
  assert.equal(detectFile(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50), "a.webp")?.mime, "image/webp");
});

test("a zip is accepted only as .docx", () => {
  const zip = bytes(0x50, 0x4b, 0x03, 0x04, 0, 0);
  assert.deepEqual(detectFile(zip, "Offer Letter.DOCX"), { kind: "docx", mime: DOCX_MIME });
  assert.equal(detectFile(zip, "archive.zip"), null);
  assert.equal(detectFile(zip, "sheet.xlsx"), null);
});

test("text files need a known extension and real text", () => {
  assert.deepEqual(detectFile(ascii("a,b\n1,2\n"), "data.csv"), { kind: "text", mime: "text/csv" });
  assert.equal(detectFile(ascii("hello"), "noextension"), null);
  assert.equal(detectFile(ascii("MZ"), "tool.exe"), null);
});

test("a binary file renamed to .txt is refused", () => {
  assert.equal(detectFile(bytes(0x4d, 0x5a, 0x00, 0x01, 0x02), "renamed.txt"), null);
  assert.equal(detectFile(bytes(0xff, 0xfe, 0xfd), "bad-utf8.txt"), null);
});

test("an image renamed to .pdf is still an image", () => {
  assert.equal(detectFile(bytes(0xff, 0xd8, 0xff, 0xe0), "scan.pdf")?.kind, "image");
});

test("file names lose paths, control characters and markup brackets", () => {
  assert.equal(safeFileName("C:\\Users\\me\\contract.pdf"), "contract.pdf");
  assert.equal(safeFileName("../../etc/passwd"), "passwd");
  assert.equal(safeFileName('a"><system>x.txt'), "asystemx.txt");
  assert.equal(safeFileName("\u0000\u0007"), "file");
});
