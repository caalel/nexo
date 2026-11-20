import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { parseCompany, parseTitle, parseUrl } from '../common/job-fields.js';

export interface UpdateApplicationInput {
  title?: string;
  company?: string | null;
  url?: string | null;
  appliedAt?: string;
}

export class UpdateApplicationPipe implements PipeTransform<unknown, UpdateApplicationInput> {
  transform(value: unknown): UpdateApplicationInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => !['title', 'company', 'url', 'appliedAt'].includes(key))) {
      throw new BadRequestException('Only title, company, url and appliedAt are accepted');
    }

    if (!['title', 'company', 'url', 'appliedAt'].some((key) => Object.hasOwn(body, key))) {
      throw new BadRequestException('At least one editable field is required');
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
      if (typeof body.appliedAt !== 'string') {
        throw new BadRequestException('appliedAt must be a valid YYYY-MM-DD date that is not in the future');
      }

      input.appliedAt = body.appliedAt;
    }

    return input;
  }
}
