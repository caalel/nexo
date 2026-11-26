import { BadRequestException } from '@nestjs/common';
import { ApplicationResumePipe } from './application-resume.pipe.js';
import { CreateApplicationPipe } from './create-application.pipe.js';

describe('Application resume inputs', () => {
  const pipe = new ApplicationResumePipe();
  const create = new CreateApplicationPipe();
  const base = { title: 'Role', appliedAt: '2020-01-01', timeZone: 'UTC' };

  it.each([null, 'resume-id', '  resume-id  '])('accepts and normalizes resumeId %s', (resumeId) => {
    expect(pipe.transform({ resumeId })).toEqual({ resumeId: resumeId?.trim() ?? null });
    expect(create.transform({ ...base, resumeId }).resumeId).toBe(resumeId?.trim() ?? null);
  });

  it('defaults an omitted creation resumeId to null', () => {
    expect(create.transform(base).resumeId).toBeNull();
  });

  it.each([undefined, null, [], 'text', 12, {}, { resumeId: undefined }, { resumeId: '', extra: true },
    { resumeId: null, extra: true }, ...['', ' \t ', 12, true, [], {}].map((resumeId) => ({ resumeId }))])
    ('rejects invalid dedicated association input %#', (input) => {
      expect(() => pipe.transform(input)).toThrow(BadRequestException);
    });

  it.each(['', ' \t ', 12, true, [], {}])('rejects invalid resumeId on creation %#', (resumeId) => {
    expect(() => create.transform({ ...base, resumeId })).toThrow(BadRequestException);
  });
});
