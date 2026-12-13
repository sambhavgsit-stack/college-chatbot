// Builds an image of a notice, and a "scanned" PDF that contains only that image.
const { createCanvas } = require("@napi-rs/canvas");

function noticeImage(lines, type = "image/png") {
  const canvas = createCanvas(1200, 120 + lines.length * 90);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#111";
  context.font = "44px sans-serif";
  lines.forEach((line, i) => context.fillText(line, 60, 110 + i * 90));
  return { buffer: canvas.toBuffer(type), width: canvas.width, height: canvas.height };
}

function scannedPdf(lines) {
  const { buffer: jpeg, width, height } = noticeImage(lines, "image/jpeg");
  const draw = "q 600 0 0 " + Math.round(600 * height / width) + " 0 0 cm /Im0 Do Q";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 ${Math.round(600 * height / width)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
    Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, Buffer.from("\nendstream")]),
    `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`,
  ];
  const parts = [Buffer.from("%PDF-1.4\n")];
  const offsets = [];
  let position = parts[0].length;
  objects.forEach((body, i) => {
    const object = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), Buffer.from(body), Buffer.from("\nendobj\n")]);
    offsets.push(position);
    position += object.length;
    parts.push(object);
  });
  const table = offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${position}\n%%EOF`));
  return Buffer.concat(parts);
}

module.exports = { noticeImage, scannedPdf };
