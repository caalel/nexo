import { BadRequestException, type PipeTransform } from '@nestjs/common';
import { assertNoNul } from '../common/no-nul.pipe.js';

export const APPLICATION_NOTE_MAX_LENGTH = 5000;

export interface ApplicationNoteInput {
  content: string;
}

export class ApplicationNotePipe implements PipeTransform<unknown, ApplicationNoteInput> {
  transform(value: unknown): ApplicationNoteInput {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('Request body must be an object');
    }

    const body = value as Record<string, unknown>;
    assertNoNul(body.content);

    if (Object.keys(body).some((key) => key !== 'content')) {
      throw new BadRequestException('Only content is accepted');
    }

    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!content) {
      throw new BadRequestException('content must be a non-empty string');
    }

    if (content.length > APPLICATION_NOTE_MAX_LENGTH) {
      throw new BadRequestException(`content must not exceed ${APPLICATION_NOTE_MAX_LENGTH} characters`);
    }

    return { content };
  }
}
