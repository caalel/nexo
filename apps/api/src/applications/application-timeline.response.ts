import type { ApplicationStatus } from '../generated/prisma/client.js';

export interface ApplicationAppliedEvent {
  type: 'APPLICATION_APPLIED';
  sequence: 0;
  appliedAt: string;
}

export interface StatusChangedEvent {
  type: 'STATUS_CHANGED';
  sequence: number;
  createdAt: string;
  fromStatus: ApplicationStatus;
  toStatus: ApplicationStatus;
}

export interface NoteCreatedEvent {
  type: 'NOTE_CREATED';
  id: string;
  sequence: number;
  createdAt: string;
  content: string;
}

export type ApplicationTimelineEvent =
  | ApplicationAppliedEvent
  | StatusChangedEvent
  | NoteCreatedEvent;

export interface ApplicationTimelineResponse {
  timeZone: string;
  events: ApplicationTimelineEvent[];
}
