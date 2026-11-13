import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { ApplicationStatus } from '../generated/prisma/client.js';

export interface ChangeApplicationStatusInput {
  status: ApplicationStatus;
}

export class ChangeApplicationStatusPipe implements PipeTransform<unknown, ChangeApplicationStatusInput> {
  transform(value: unknown): ChangeApplicationStatusInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => key !== 'status')) {
      throw new BadRequestException('Only status is accepted');
    }

    if (typeof body.status !== 'string' || !Object.values(ApplicationStatus).includes(body.status as ApplicationStatus)) {
      throw new BadRequestException('status must be a valid application status');
    }

    return { status: body.status as ApplicationStatus };
  }
}
