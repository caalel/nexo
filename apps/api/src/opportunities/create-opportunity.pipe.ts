import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { parseCompany, parseTitle, parseUrl } from '../common/job-fields.js';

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

    return {
      title: parseTitle(body.title),
      company: parseCompany(body.company),
      url: parseUrl(body.url),
    };
  }
}
