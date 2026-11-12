import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { parseCompany, parseTitle, parseUrl } from '../common/job-fields.js';

export interface UpdateOpportunityInput {
  title?: string;
  company?: string | null;
  url?: string | null;
}

export class UpdateOpportunityPipe implements PipeTransform<unknown, UpdateOpportunityInput> {
  transform(value: unknown): UpdateOpportunityInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => key !== 'title' && key !== 'url' && key !== 'company')) {
      throw new BadRequestException('Only title, company and url are accepted');
    }

    const input: UpdateOpportunityInput = {};
    if (Object.hasOwn(body, 'title')) {
      input.title = parseTitle(body.title);
    }
    if (Object.hasOwn(body, 'company')) {
      input.company = parseCompany(body.company);
    }
    if (Object.hasOwn(body, 'url')) {
      input.url = parseUrl(body.url);
    }

    return input;
  }
}
