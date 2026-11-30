import { BadRequestException, type PipeTransform } from '@nestjs/common';

export function containsNul(value: unknown): boolean {
  return typeof value === 'string' && value.includes('\u0000');
}

export function assertNoNul(value: unknown): void {
  if (containsNul(value)) {
    throw new BadRequestException('Text must not contain NUL characters');
  }
}

export class NoNulPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    assertNoNul(value);

    return value;
  }
}
