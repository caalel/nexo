import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { assertNoNul } from '../common/no-nul.pipe.js';

export interface ApplicationResumeInput {
  resumeId: string | null;
}

export function parseResumeId(value: unknown): string | null {
  assertNoNul(value);

  if (value === null) {
    return null;
  }

  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException('resumeId must be a non-empty string or null');
  }

  return value.trim();
}

export class ApplicationResumePipe implements PipeTransform<unknown, ApplicationResumeInput> {
  transform(value: unknown): ApplicationResumeInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (!Object.hasOwn(body, 'resumeId') || Object.keys(body).some((key) => key !== 'resumeId')) {
      throw new BadRequestException('Only the required resumeId property is accepted');
    }

    return { resumeId: parseResumeId(body.resumeId) };
  }
}
