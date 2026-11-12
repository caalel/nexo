import { Injectable, NotFoundException } from '@nestjs/common';
import { generateId } from 'better-auth';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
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
    const [application] = await this.prisma.application.updateManyAndReturn({
      where: { id, userId },
      data: input,
      select: applicationSelect,
    });
    if (!application) {
      throw new NotFoundException('Application not found');
    }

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
}
