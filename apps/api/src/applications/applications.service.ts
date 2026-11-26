import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { generateId } from 'better-auth';
import type { ApplicationStatus, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { formatCalendarDate, parseAppliedAt, parseTimeZone } from './application-date.js';
import type { ApplicationNoteInput } from './application-note.pipe.js';
import type { ApplicationTimelineEvent, ApplicationTimelineResponse } from './application-timeline.response.js';
import type { ChangeApplicationStatusInput } from './change-application-status.pipe.js';
import type { CreateApplicationInput } from './create-application.pipe.js';
import type { UpdateApplicationInput } from './update-application.pipe.js';
import type { ApplicationResumeInput } from './application-resume.pipe.js';

const applicationSelect = {
  id: true,
  title: true,
  company: true,
  url: true,
  appliedAt: true,
  timeZone: true,
  status: true,
  resumeId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ApplicationSelect;

const noteSelect = {
  id: true,
  applicationId: true,
  content: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ApplicationNoteSelect;

type SelectedApplication = Prisma.ApplicationGetPayload<{ select: typeof applicationSelect }>;

interface LockedApplication {
  resumeId: string | null;
  status: ApplicationStatus;
  appliedAt: Date;
  timeZone: string;
  lastEventSequence: number;
  lastEventAt: Date | null;
}

function toResponse(application: SelectedApplication) {
  return {
    ...application,
    appliedAt: application.appliedAt.toISOString().slice(0, 10),
  };
}

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  private async lockApplication(tx: Prisma.TransactionClient, userId: string, id: string): Promise<LockedApplication> {
    // Event writers, date edits and resume association changes share this lock.
    const rows = await tx.$queryRaw<LockedApplication[]>`
      SELECT "status", "appliedAt", "timeZone", "lastEventSequence", "lastEventAt", "resumeId" FROM "application"
      WHERE "id" = ${id} AND "userId" = ${userId}
      FOR UPDATE
    `;

    if (!rows[0]) {
      throw new NotFoundException('Application not found');
    }

    return rows[0];
  }

  private async nextEvent(tx: Prisma.TransactionClient, application: LockedApplication) {
    // Match the TIMESTAMP(3) columns before comparing and storing the database clock value.
    const [row] = await tx.$queryRaw<Array<{ createdAt: Date }>>`
      SELECT (clock_timestamp() AT TIME ZONE 'UTC')::timestamp(3) AS "createdAt"
    `;
    const createdAt = row.createdAt;

    if (application.lastEventAt && createdAt < application.lastEventAt) {
      throw new ConflictException('Event timestamp precedes the last recorded event');
    }

    if (formatCalendarDate(createdAt, parseTimeZone(application.timeZone))
      < application.appliedAt.toISOString().slice(0, 10)) {
      throw new BadRequestException('Event date cannot be before appliedAt');
    }

    return { sequence: application.lastEventSequence + 1, createdAt };
  }

  async create(userId: string, input: CreateApplicationInput) {
    const application = await this.prisma.$transaction(async (tx) => {
      if (input.resumeId !== null) {
        await this.lockResume(tx, userId, input.resumeId);
      }

      return tx.application.create({
        data: { ...input, id: generateId(), userId, status: 'AWAITING_RESPONSE' },
        select: applicationSelect,
      });
    });

    return toResponse(application);
  }

  private async lockResume(tx: Prisma.TransactionClient, userId: string, id: string) {
    // Lock the resume before the application, matching the order of a resume deletion and its SetNull action.
    // FOR SHARE also prevents ownership changes until the association transaction commits.
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "resume" WHERE "id" = ${id} AND "userId" = ${userId} FOR SHARE
    `;

    if (!rows[0]) {
      throw new NotFoundException('Resume not found');
    }
  }

  async changeResume(userId: string, id: string, input: ApplicationResumeInput) {
    const application = await this.prisma.$transaction(async (tx) => {
      if (input.resumeId !== null) {
        await this.lockResume(tx, userId, input.resumeId);
      }

      const locked = await this.lockApplication(tx, userId, id);
      if (locked.resumeId === input.resumeId) {
        return tx.application.findFirstOrThrow({ where: { id, userId }, select: applicationSelect });
      }

      return tx.application.update({
        where: { id, userId },
        data: { resumeId: input.resumeId },
        select: applicationSelect,
      });
    });

    return toResponse(application);
  }

  async findAll(userId: string) {
    const applications = await this.prisma.application.findMany({
      where: { userId },
      orderBy: [{ appliedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      select: applicationSelect,
    });

    return applications.map(toResponse);
  }

  async findOne(userId: string, id: string) {
    const application = await this.prisma.application.findFirst({
      where: { id, userId },
      select: applicationSelect,
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    return toResponse(application);
  }

  async findTimeline(userId: string, id: string): Promise<ApplicationTimelineResponse> {
    const application = await this.prisma.application.findFirst({
      where: { id, userId },
      select: {
        appliedAt: true,
        timeZone: true,
        statusHistory: {
          select: { sequence: true, createdAt: true, fromStatus: true, toStatus: true },
        },
        notes: {
          select: { id: true, sequence: true, createdAt: true, content: true },
        },
      },
    });

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    const events: ApplicationTimelineEvent[] = [
      { type: 'APPLICATION_APPLIED', sequence: 0, appliedAt: application.appliedAt.toISOString().slice(0, 10) },
      ...application.statusHistory.map((change): ApplicationTimelineEvent => ({
        type: 'STATUS_CHANGED',
        ...change,
        createdAt: change.createdAt.toISOString(),
      })),
      ...application.notes.map((note): ApplicationTimelineEvent => ({
        type: 'NOTE_CREATED',
        ...note,
        createdAt: note.createdAt.toISOString(),
      })),
    ];
    events.sort((left, right) => left.sequence - right.sequence);

    return { timeZone: application.timeZone, events };
  }

  async update(userId: string, id: string, input: UpdateApplicationInput) {
    const { appliedAt: appliedAtInput, ...data } = input;
    let application: SelectedApplication | undefined;

    if (appliedAtInput !== undefined) {
      application = await this.prisma.$transaction(async (tx) => {
        const locked = await this.lockApplication(tx, userId, id);
        const dateFormatter = parseTimeZone(locked.timeZone);
        const appliedAt = parseAppliedAt(appliedAtInput, dateFormatter);

        const firstChange = await tx.applicationStatusHistory.findFirst({
          where: { applicationId: id },
          orderBy: { sequence: 'asc' },
          select: { createdAt: true },
        });
        const firstNote = await tx.applicationNote.findFirst({
          where: { applicationId: id },
          orderBy: { sequence: 'asc' },
          select: { createdAt: true },
        });
        const earliestEvent = [firstChange?.createdAt, firstNote?.createdAt]
          .filter((date): date is Date => date !== undefined)
          .sort((left, right) => left.getTime() - right.getTime())[0];
        if (earliestEvent && appliedAt.toISOString().slice(0, 10) > formatCalendarDate(earliestEvent, dateFormatter)) {
          throw new BadRequestException('appliedAt cannot be after the first event');
        }

        return tx.application.update({ where: { id }, data: { ...data, appliedAt }, select: applicationSelect });
      });
    } else {
      [application] = await this.prisma.application.updateManyAndReturn({
        where: { id, userId },
        data,
        select: applicationSelect,
      });
    }

    if (!application) {
      throw new NotFoundException('Application not found');
    }

    return toResponse(application);
  }

  async changeStatus(userId: string, id: string, input: ChangeApplicationStatusInput) {
    const application = await this.prisma.$transaction(async (tx) => {
      const locked = await this.lockApplication(tx, userId, id);
      if (locked.status === input.status) {
        throw new BadRequestException('Application already has this status');
      }

      const { sequence, createdAt } = await this.nextEvent(tx, locked);

      const updated = await tx.application.update({
        where: { id },
        data: { status: input.status, lastEventSequence: sequence, lastEventAt: createdAt },
        select: applicationSelect,
      });
      await tx.applicationStatusHistory.create({
        data: {
          id: generateId(),
          applicationId: id,
          sequence,
          fromStatus: locked.status,
          toStatus: input.status,
          createdAt,
        },
      });

      return updated;
    });

    return toResponse(application);
  }

  async undoStatus(userId: string, id: string) {
    const application = await this.prisma.$transaction(async (tx) => {
      await this.lockApplication(tx, userId, id);

      const lastChange = await tx.applicationStatusHistory.findFirst({
        where: { applicationId: id },
        orderBy: { sequence: 'desc' },
        select: { id: true, fromStatus: true },
      });
      if (!lastChange) {
        throw new BadRequestException('No status change to undo');
      }

      const updated = await tx.application.update({
        where: { id },
        data: { status: lastChange.fromStatus },
        select: applicationSelect,
      });
      await tx.applicationStatusHistory.delete({ where: { id: lastChange.id } });

      return updated;
    });

    return toResponse(application);
  }

  async remove(userId: string, id: string) {
    const { count } = await this.prisma.application.deleteMany({
      where: { id, userId },
    });

    if (count === 0) {
      throw new NotFoundException('Application not found');
    }
  }

  async createNote(userId: string, applicationId: string, input: ApplicationNoteInput) {
    return this.prisma.$transaction(async (tx) => {
      const locked = await this.lockApplication(tx, userId, applicationId);
      const { sequence, createdAt } = await this.nextEvent(tx, locked);
      const note = await tx.applicationNote.create({
        data: { id: generateId(), applicationId, content: input.content, sequence, createdAt },
        select: noteSelect,
      });
      await tx.application.update({
        where: { id: applicationId },
        data: { lastEventSequence: sequence, lastEventAt: createdAt },
      });

      return note;
    });
  }

  async findNotes(userId: string, applicationId: string) {
    const application = await this.findOne(userId, applicationId);

    const notes = await this.prisma.applicationNote.findMany({
      where: { applicationId },
      orderBy: { sequence: 'asc' },
      select: noteSelect,
    });

    return { timeZone: application.timeZone, notes };
  }

  async updateNote(userId: string, applicationId: string, noteId: string, input: ApplicationNoteInput) {
    const [note] = await this.prisma.applicationNote.updateManyAndReturn({
      where: { id: noteId, applicationId, application: { userId } },
      data: { content: input.content },
      select: noteSelect,
    });

    if (!note) {
      throw new NotFoundException('Application note not found');
    }

    return note;
  }

  async removeNote(userId: string, applicationId: string, noteId: string) {
    const { count } = await this.prisma.applicationNote.deleteMany({
      where: { id: noteId, applicationId, application: { userId } },
    });

    if (count === 0) {
      throw new NotFoundException('Application note not found');
    }
  }
}
