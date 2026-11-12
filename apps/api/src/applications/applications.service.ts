import { Injectable } from '@nestjs/common';
import { generateId } from 'better-auth';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateApplicationInput } from './create-application.pipe.js';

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

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, input: CreateApplicationInput) {
    const application = await this.prisma.application.create({
      data: { ...input, id: generateId(), userId, status: 'AWAITING_RESPONSE' },
      select: applicationSelect,
    });

    return {
      ...application,
      appliedAt: application.appliedAt.toISOString().slice(0, 10),
    };
  }
}
