// A complete one-page PDF with byte-accurate cross-reference offsets.
export function createPdf(size?: number): Buffer<ArrayBuffer> {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
  ];

  function build(padding: number) {
    let text = '%PDF-1.7\n';
    if (padding > 0) {
      text += `%${' '.repeat(padding - 2)}\n`;
    }

    const offsets = [0];
    for (const [index, object] of objects.entries()) {
      offsets.push(Buffer.byteLength(text));
      text += `${index + 1} 0 obj\n${object}\nendobj\n`;
    }

    const xref = Buffer.byteLength(text);
    text += 'xref\n0 4\n0000000000 65535 f \n';
    text += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
    text += `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(text);
  }

  const pdf = build(0);
  if (size === undefined) {
    return pdf;
  }

  // Padding also changes the decimal width of the startxref offset.
  let padding = size - pdf.length;
  for (;;) {
    const result = build(padding);
    if (result.length === size) {
      return result;
    }
    padding += size - result.length;
  }
}

export function createXrefStreamPdf(): Buffer<ArrayBuffer> {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>',
  ];
  let text = '%PDF-1.7\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(text));
    text += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }

  const xref = Buffer.byteLength(text);
  offsets.push(xref);
  const entries = Buffer.alloc(5 * 7);
  for (const [index, offset] of offsets.entries()) {
    entries.writeUInt8(index === 0 ? 0 : 1, index * 7);
    entries.writeUInt32BE(offset, index * 7 + 1);
    entries.writeUInt16BE(index === 0 ? 65535 : 0, index * 7 + 5);
  }

  return Buffer.concat([
    Buffer.from(`${text}4 0 obj\n<< /Type /XRef /Size 5 /Root 1 0 R /W [1 4 2] /Length ${entries.length} >>\nstream\n`),
    entries,
    Buffer.from(`\nendstream\nendobj\nstartxref\n${xref}\n%%EOF\n`),
  ]);
}
