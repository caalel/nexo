import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { parseCompany, parseTitle, parseUrl } from '../common/job-fields.js';
import { parseAppliedAt, parseTimeZone } from './application-date.js';
import { parseResumeId } from './application-resume.pipe.js';

export interface CreateApplicationInput {
  title: string;
  company: string | null;
  url: string | null;
  appliedAt: Date;
  timeZone: string;
  resumeId: string | null;
}

export class CreateApplicationPipe implements PipeTransform<unknown, CreateApplicationInput> {
  transform(value: unknown): CreateApplicationInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => !['title', 'company', 'url', 'appliedAt', 'timeZone', 'resumeId'].includes(key))) {
      throw new BadRequestException('Only title, company, url, appliedAt, timeZone and resumeId are accepted');
    }

    const dateFormatter = parseTimeZone(body.timeZone);

    return {
      title: parseTitle(body.title),
      company: parseCompany(body.company),
      url: parseUrl(body.url),
      appliedAt: parseAppliedAt(body.appliedAt, dateFormatter),
      timeZone: body.timeZone as string,
      resumeId: Object.hasOwn(body, 'resumeId') ? parseResumeId(body.resumeId) : null,
    };
  }
}
