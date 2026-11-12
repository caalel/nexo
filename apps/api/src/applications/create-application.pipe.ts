import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { parseCompany, parseTitle, parseUrl } from '../common/job-fields.js';

export interface CreateApplicationInput {
  title: string;
  company: string | null;
  url: string | null;
  appliedAt: Date;
}

function parseTimeZone(value: unknown): Intl.DateTimeFormat {
  if (typeof value !== 'string' || !value) {
    throw new BadRequestException('timeZone must be a valid IANA time zone');
  }

  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: value,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch (error) {
    if (error instanceof RangeError) {
      throw new BadRequestException('timeZone must be a valid IANA time zone');
    }

    throw error;
  }
}

function parseAppliedAt(value: unknown, dateFormatter: Intl.DateTimeFormat): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    throw new BadRequestException('appliedAt must be a valid YYYY-MM-DD date that is not in the future');
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  
  const formattedParts = dateFormatter.formatToParts(new Date());
  const entries = formattedParts.map((part) => [part.type, part.value]);
  const dateParts = Object.fromEntries(entries);
  const today = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || value > today) {
    throw new BadRequestException('appliedAt must be a valid YYYY-MM-DD date that is not in the future');
  }

  return date;
}

export class CreateApplicationPipe implements PipeTransform<unknown, CreateApplicationInput> {
  transform(value: unknown): CreateApplicationInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => !['title', 'company', 'url', 'appliedAt', 'timeZone'].includes(key))) {
      throw new BadRequestException('Only title, company, url, appliedAt and timeZone are accepted');
    }

    const dateFormatter = parseTimeZone(body.timeZone);

    return {
      title: parseTitle(body.title),
      company: parseCompany(body.company),
      url: parseUrl(body.url),
      appliedAt: parseAppliedAt(body.appliedAt, dateFormatter),
    };
  }
}
