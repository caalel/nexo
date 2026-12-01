import { BadRequestException } from '@nestjs/common';
import { assertNoNul } from './no-nul.pipe.js';

export function parseTitle(value: unknown): string {
  assertNoNul(value);

  const title = typeof value === 'string' ? value.trim() : null;
  if (!title || title.length > 200) {
    throw new BadRequestException('title must be a non-empty string with at most 200 characters');
  }

  return title;
}

export function parseCompany(value: unknown): string | null {
  assertNoNul(value);

  if (value !== undefined && value !== null && typeof value !== 'string') {
    throw new BadRequestException('company must be a string or null');
  }

  const company = typeof value === 'string' ? value.trim() || null : null;
  if (company !== null && company.length > 200) {
    throw new BadRequestException('company must have at most 200 characters');
  }

  return company;
}

export function parseUrl(value: unknown): string | null {
  assertNoNul(value);

  if (value !== undefined && value !== null && typeof value !== 'string') {
    throw new BadRequestException('url must be a string or null');
  }

  const url = typeof value === 'string' ? value.trim() || null : null;
  if (url !== null) {
    const parsed = URL.canParse(url) ? new URL(url) : null;
    if (
      url.length > 2048
      || !parsed
      || !['http:', 'https:'].includes(parsed.protocol)
      || !/^https?:\/\//i.test(url)
    ) {
      throw new BadRequestException('url must be an absolute HTTP(S) URL with at most 2048 characters');
    }
  }

  return url;
}
