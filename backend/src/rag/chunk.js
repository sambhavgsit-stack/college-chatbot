// Splits text into overlapping passages, preferring paragraph and sentence boundaries.
function splitUnits(text, size) {
  const clean = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const units = [];
  for (const piece of clean.split(/(?<=[.!?।])\s+|\n+/)) {
    let rest = piece.trim();
    while (rest.length > size) {
      let cut = rest.lastIndexOf(" ", size);
      if (cut < size / 2) cut = size;
      units.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) units.push(rest);
  }
  return units;
}

function chunkText(text, { size = 900, overlap = 150 } = {}) {
  const chunks = [];
  let current = [];
  let length = 0;
  for (const unit of splitUnits(text || "", size)) {
    if (length + unit.length > size && current.length) {
      chunks.push(current.join("\n"));
      const carried = [];
      let carriedLength = 0;
      for (let i = current.length - 1; i >= 0 && carriedLength + current[i].length <= overlap; i--) {
        carried.unshift(current[i]);
        carriedLength += current[i].length + 1;
      }
      current = carriedLength + unit.length > size ? [] : carried;
      length = current.reduce((n, u) => n + u.length + 1, 0);
    }
    current.push(unit);
    length += unit.length + 1;
  }
  if (current.length) chunks.push(current.join("\n"));
  return chunks;
}

// Pages are chunked separately so every passage keeps an exact page number for citations.
function chunkPages(pages, options) {
  const paged = pages.length > 1;
  return pages.flatMap((text, i) => chunkText(text, options).map(t => ({ text: t, page: paged ? i + 1 : null })));
}

module.exports = { chunkText, chunkPages };
