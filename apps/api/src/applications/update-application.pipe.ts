import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { parseCompany, parseTitle, parseUrl } from '../common/job-fields.js';
import { parseAppliedAt, parseTimeZone } from './application-date.js';

export interface UpdateApplicationInput {
  title?: string;
  company?: string | null;
  url?: string | null;
  appliedAt?: Date;
  dateFormatter?: Intl.DateTimeFormat;
}

export class UpdateApplicationPipe implements PipeTransform<unknown, UpdateApplicationInput> {
  transform(value: unknown): UpdateApplicationInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => !['title', 'company', 'url', 'appliedAt', 'timeZone'].includes(key))) {
      throw new BadRequestException('Only title, company, url, appliedAt and timeZone are accepted');
    }

    if (!['title', 'company', 'url', 'appliedAt'].some((key) => Object.hasOwn(body, key))) {
      throw new BadRequestException('At least one editable field is required');
    }

    if (Object.hasOwn(body, 'timeZone') && !Object.hasOwn(body, 'appliedAt')) {
      throw new BadRequestException('timeZone requires appliedAt');
    }

    const input: UpdateApplicationInput = {};
    if (Object.hasOwn(body, 'title')) {
      input.title = parseTitle(body.title);
    }
    if (Object.hasOwn(body, 'company')) {
      input.company = parseCompany(body.company);
    }
    if (Object.hasOwn(body, 'url')) {
      input.url = parseUrl(body.url);
    }
    if (Object.hasOwn(body, 'appliedAt')) {
      const dateFormatter = parseTimeZone(body.timeZone);
      input.appliedAt = parseAppliedAt(body.appliedAt, dateFormatter);
      input.dateFormatter = dateFormatter;
    }

    return input;
  }
}
