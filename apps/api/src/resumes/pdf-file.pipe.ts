import { BadRequestException, PayloadTooLargeException, type PipeTransform } from '@nestjs/common';
import { assertNoNul } from '../common/no-nul.pipe.js';

export const MAX_RESUME_SIZE = 5 * 1024 * 1024;

interface UploadedPdfFile {
  originalname: string;
  buffer: Buffer<ArrayBuffer>;
}

export interface CreateResumeInput {
  fileName: string;
  content: Buffer<ArrayBuffer>;
}

// Basic structural screening does not guarantee integrity, readability, or absence of malicious content.
function hasPdfStructure(content: Buffer): boolean {
  const header = content.subarray(0, 16).toString('latin1');
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(header)) {
    return false;
  }

  const tail = content.subarray(-4096).toString('latin1');
  // eslint-disable-next-line no-control-regex -- NUL is permitted PDF whitespace after the EOF marker.
  const end = /startxref\s+(\d+)\s+%%EOF[\x00\t\n\f\r ]*$/.exec(tail);
  if (!end) {
    return false;
  }

  const offset = Number(end[1]);
  if (!Number.isSafeInteger(offset) || offset < 9 || offset >= content.length) {
    return false;
  }

  // Check the referenced cross-reference table or stream without decoding PDF objects.
  const xref = content.subarray(offset, offset + 4096).toString('latin1');
  return /^xref\s+\d+\s+\d+\s/.test(xref)
    || /^\d+\s+\d+\s+obj\s*<<[\s\S]*?\/Type\s*\/XRef\b[\s\S]*?>>\s*stream[\r\n]/.test(xref);
}

export class PdfFilePipe implements PipeTransform<UploadedPdfFile | undefined, CreateResumeInput> {
  transform(file: UploadedPdfFile | undefined): CreateResumeInput {
    if (!file || file.buffer.length === 0) {
      throw new BadRequestException('A non-empty PDF file is required');
    }

    assertNoNul(file.originalname);

    if (file.buffer.length > MAX_RESUME_SIZE) {
      throw new PayloadTooLargeException('Resume must not exceed 5 MiB');
    }

    if (!hasPdfStructure(file.buffer)) {
      throw new BadRequestException('File does not pass basic PDF structural screening');
    }

    return { fileName: file.originalname, content: file.buffer };
  }
}
