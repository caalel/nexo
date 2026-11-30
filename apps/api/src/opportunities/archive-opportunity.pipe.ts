import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { assertNoNul } from '../common/no-nul.pipe.js';

export interface ArchiveOpportunityInput {
  archiveReason: string | null;
}

export class ArchiveOpportunityPipe implements PipeTransform<unknown, ArchiveOpportunityInput> {
  transform(value: unknown): ArchiveOpportunityInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    assertNoNul(body.archiveReason);

    if (Object.keys(body).some((key) => key !== 'archiveReason')) {
      throw new BadRequestException('Only archiveReason is accepted');
    }

    if (body.archiveReason !== undefined && body.archiveReason !== null && typeof body.archiveReason !== 'string') {
      throw new BadRequestException('archiveReason must be a string or null');
    }

    const archiveReason = typeof body.archiveReason === 'string' ? body.archiveReason.trim() || null : null;
    if (archiveReason !== null && archiveReason.length > 500) {
      throw new BadRequestException('archiveReason must have at most 500 characters');
    }

    return { archiveReason };
  }
}
