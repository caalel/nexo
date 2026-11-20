import { BadRequestException } from '@nestjs/common';

export function parseTimeZone(value: unknown): Intl.DateTimeFormat {
  if (typeof value !== 'string' || !value || /^[+-]\d/.test(value)) {
    throw new BadRequestException('timeZone must be a valid IANA time zone');
  }

  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: value,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch (error) {
    if (error instanceof RangeError) {
      throw new BadRequestException('timeZone must be a valid IANA time zone');
    }

    throw error;
  }
}

export function formatCalendarDate(date: Date, dateFormatter: Intl.DateTimeFormat): string {
  const formattedParts = dateFormatter.formatToParts(date);
  const entries = formattedParts.map((part) => [part.type, part.value]);
  const dateParts = Object.fromEntries(entries);

  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

export function parseAppliedAt(value: unknown, dateFormatter: Intl.DateTimeFormat): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    throw new BadRequestException('appliedAt must be a valid YYYY-MM-DD date that is not in the future');
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  const today = formatCalendarDate(new Date(), dateFormatter);

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || value > today) {
    throw new BadRequestException('appliedAt must be a valid YYYY-MM-DD date that is not in the future');
  }

  return date;
}
