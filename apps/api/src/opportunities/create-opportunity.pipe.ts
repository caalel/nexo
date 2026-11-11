import { BadRequestException, type PipeTransform } from '@nestjs/common';

export interface CreateOpportunityInput {
  title: string;
  company: string | null;
  url: string | null;
}

export function parseOpportunityTitle(value: unknown): string {
  const title = typeof value === 'string' ? value.trim() : null;
  if (!title || title.length > 200) {
    throw new BadRequestException('title must be a non-empty string with at most 200 characters');
  }

  return title;
}

export function parseOpportunityCompany(value: unknown): string | null {
  if (value !== undefined && value !== null && typeof value !== 'string') {
    throw new BadRequestException('company must be a string or null');
  }

  const company = typeof value === 'string' ? value.trim() || null : null;
  if (company !== null && company.length > 200) {
    throw new BadRequestException('company must have at most 200 characters');
  }

  return company;
}

export function parseOpportunityUrl(value: unknown): string | null {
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

export class CreateOpportunityPipe implements PipeTransform<unknown, CreateOpportunityInput> {
  transform(value: unknown): CreateOpportunityInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => key !== 'title' && key !== 'url' && key !== 'company')) {
      throw new BadRequestException('Only title, company and url are accepted');
    }

    return {
      title: parseOpportunityTitle(body.title),
      company: parseOpportunityCompany(body.company),
      url: parseOpportunityUrl(body.url),
    };
  }
}
