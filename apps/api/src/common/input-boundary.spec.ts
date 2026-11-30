import { BadRequestException } from '@nestjs/common';
import { CreateOpportunityPipe } from '../opportunities/create-opportunity.pipe.js';
import { UpdateOpportunityPipe } from '../opportunities/update-opportunity.pipe.js';
import { ArchiveOpportunityPipe } from '../opportunities/archive-opportunity.pipe.js';
import { CreateApplicationPipe } from '../applications/create-application.pipe.js';
import { ApplicationNotePipe } from '../applications/application-note.pipe.js';
import { ApplicationResumePipe } from '../applications/application-resume.pipe.js';
import { UpdateApplicationPipe } from '../applications/update-application.pipe.js';
import { NoNulPipe } from './no-nul.pipe.js';
import { PdfFilePipe } from '../resumes/pdf-file.pipe.js';
import { createPdf } from '../../test/fixtures/pdf.js';

describe('NUL input boundaries', () => {
  it('rejects a NUL in an uploaded filename', () => {
    const file = { originalname: 'resume\u0000.pdf', buffer: createPdf() };

    expect(() => new PdfFilePipe().transform(file)).toThrow(BadRequestException);
  });

  it.each([
    [new CreateOpportunityPipe(), { title: 'role\u0000' }],
    [new UpdateOpportunityPipe(), { company: 'company\u0000' }],
    [new UpdateApplicationPipe(), { url: 'https://example.com/\u0000' }],
    [new ArchiveOpportunityPipe(), { archiveReason: 'reason\u0000' }],
    [new ApplicationNotePipe(), { content: 'note\u0000' }],
    [new ApplicationResumePipe(), { resumeId: 'resume\u0000' }],
    [new CreateApplicationPipe(), {
      title: 'role', appliedAt: '2020-01-01', timeZone: 'UTC', resumeId: 'resume\u0000',
    }],
  ])('rejects NUL in parsed text %#', (pipe, input) => {
    expect(() => pipe.transform(input)).toThrow(BadRequestException);
  });

  it('preserves identifiers containing valid Unicode without normalization', () => {
    const id = 'ação-日本語-👩🏽‍💻-e\u0301';

    expect(new NoNulPipe().transform(id)).toBe(id);
  });
});
