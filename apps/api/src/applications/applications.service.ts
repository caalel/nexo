import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { generateId } from 'better-auth';
import type { ApplicationStatus, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { formatCalendarDate } from './application-date.js';
import type { ApplicationNoteInput } from './application-note.pipe.js';
import type { ChangeApplicationStatusInput } from './change-application-status.pipe.js';
import type { CreateApplicationInput } from './create-application.pipe.js';
import type { UpdateApplicationInput } from './update-application.pipe.js';

const applicationSelect = {
  id: true,
  title: true,
  company: true,
  url: true,
  appliedAt: true,
  status: true,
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

function toResponse(application: SelectedApplication) {
  return {
    ...application,
    appliedAt: application.appliedAt.toISOString().slice(0, 10),
  };
}

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  private async lockApplication(tx: Prisma.TransactionClient, userId: string, id: string): Promise<ApplicationStatus> {
    // Both status changes and date edits lock the same row before checking related history.
    const rows = await tx.$queryRaw<Array<{ status: ApplicationStatus }>>`
      SELECT "status" FROM "application"
      WHERE "id" = ${id} AND "userId" = ${userId}
      FOR UPDATE
    `;

    if (!rows[0]) {
      throw new NotFoundException('Application not found');
    }

    return rows[0].status;
  }

  async create(userId: string, input: CreateApplicationInput) {
    const application = await this.prisma.application.create({
      data: { ...input, id: generateId(), userId, status: 'AWAITING_RESPONSE' },
      select: applicationSelect,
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

  async update(userId: string, id: string, input: UpdateApplicationInput) {
    const { dateFormatter, ...data } = input;
    const appliedAt = data.appliedAt;
    let application: SelectedApplication | undefined;

    if (appliedAt && dateFormatter) {
      application = await this.prisma.$transaction(async (tx) => {
        await this.lockApplication(tx, userId, id);

        const firstChange = await tx.applicationStatusHistory.findFirst({
          where: { applicationId: id },
          orderBy: { sequence: 'asc' },
          select: { createdAt: true },
        });
        if (firstChange && appliedAt.toISOString().slice(0, 10) > formatCalendarDate(firstChange.createdAt, dateFormatter)) {
          throw new BadRequestException('appliedAt cannot be after the first status change');
        }

        return tx.application.update({ where: { id }, data, select: applicationSelect });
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
      const fromStatus = await this.lockApplication(tx, userId, id);
      if (fromStatus === input.status) {
        throw new BadRequestException('Application already has this status');
      }

      const lastChange = await tx.applicationStatusHistory.findFirst({
        where: { applicationId: id },
        orderBy: { sequence: 'desc' },
        select: { sequence: true },
      });

      const updated = await tx.application.update({
        where: { id },
        data: { status: input.status },
        select: applicationSelect,
      });
      await tx.applicationStatusHistory.create({
        data: {
          id: generateId(),
          applicationId: id,
          sequence: (lastChange?.sequence ?? 0) + 1,
          fromStatus,
          toStatus: input.status,
          createdAt: new Date(),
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
    await this.findOne(userId, applicationId);

    return this.prisma.applicationNote.create({
      data: { id: generateId(), applicationId, content: input.content },
      select: noteSelect,
    });
  }

  async findNotes(userId: string, applicationId: string) {
    await this.findOne(userId, applicationId);

    return this.prisma.applicationNote.findMany({
      where: { applicationId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: noteSelect,
    });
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
