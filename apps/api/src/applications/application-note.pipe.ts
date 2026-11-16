import { BadRequestException, type PipeTransform } from '@nestjs/common';

export interface ApplicationNoteInput {
  content: string;
}

export class ApplicationNotePipe implements PipeTransform<unknown, ApplicationNoteInput> {
  transform(value: unknown): ApplicationNoteInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    if (Object.keys(body).some((key) => key !== 'content')) {
      throw new BadRequestException('Only content is accepted');
    }

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!content) {
      throw new BadRequestException('content must be a non-empty string');
    }

    return { content };
  }
}
