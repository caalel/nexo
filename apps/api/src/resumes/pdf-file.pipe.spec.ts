import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { createPdf, createXrefStreamPdf } from '../../test/fixtures/pdf.js';
import { MAX_RESUME_SIZE, PdfFilePipe } from './pdf-file.pipe.js';

describe('PdfFilePipe', () => {
  const pipe = new PdfFilePipe();

  it('accepts a fixture passing basic PDF structural screening regardless of filename and MIME type', () => {
    const file = { originalname: 'original.txt', mimetype: 'text/plain', buffer: createPdf() };

    expect(pipe.transform(file)).toEqual({ fileName: file.originalname, content: file.buffer });
  });

  it('accepts a binary cross-reference stream fixture passing basic PDF structural screening', () => {
    const buffer = createXrefStreamPdf();

    expect(pipe.transform({ originalname: 'stream.pdf', buffer }).content).toEqual(buffer);
  });

  it.each([
    undefined,
    { originalname: 'empty.pdf', buffer: Buffer.alloc(0) },
    { originalname: 'fake.pdf', buffer: Buffer.from('not a PDF') },
    { originalname: 'fake.pdf', buffer: Buffer.from('%PDF-1.7\njust text\n%%EOF') },
    { originalname: 'truncated.pdf', buffer: createPdf().subarray(0, -8) },
    { originalname: 'broken.pdf', buffer: Buffer.from(createPdf().toString().replace('startxref\n', 'startxref\n999')) },
  ])('rejects missing or empty files and content failing basic PDF structural screening %#', (file) => {
    expect(() => pipe.transform(file)).toThrow(BadRequestException);
  });

  it('describes a structural screening failure without claiming comprehensive PDF validation', () => {
    const file = { originalname: 'resume.pdf', buffer: Buffer.from('not a PDF') };

    expect(() => pipe.transform(file)).toThrow('File does not pass basic PDF structural screening');
  });

  it('accepts exactly 5 MiB and rejects one byte more', () => {
    const maximum = { originalname: 'large.pdf', buffer: createPdf(MAX_RESUME_SIZE) };

    expect(pipe.transform(maximum).content.length).toBe(MAX_RESUME_SIZE);
    expect(() => pipe.transform({ ...maximum, buffer: createPdf(MAX_RESUME_SIZE + 1) }))
      .toThrow(PayloadTooLargeException);
  });
});
