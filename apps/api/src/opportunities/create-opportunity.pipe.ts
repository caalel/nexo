import { BadRequestException, type PipeTransform } from '@nestjs/common';

export interface CreateOpportunityInput {
  title: string;
  company: string | null;
  url: string | null;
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

    const title = typeof body.title === 'string' ? body.title.trim() : null;
    if (!title || title.length > 200) {
      throw new BadRequestException('title must be a non-empty string with at most 200 characters');
    }

    if (body.company !== undefined && body.company !== null && typeof body.company !== 'string') {
      throw new BadRequestException('company must be a string or null');
    }

    const company = typeof body.company === 'string' ? body.company.trim() || null : null;
    if (company !== null && company.length > 200) {
      throw new BadRequestException('company must have at most 200 characters');
    }

    if (body.url !== undefined && body.url !== null && typeof body.url !== 'string') {
      throw new BadRequestException('url must be a string or null');
    }

    const url = typeof body.url === 'string' ? body.url.trim() || null : null;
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

    return { title, company, url };
  }
}
