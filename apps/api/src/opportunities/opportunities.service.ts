import { Injectable } from '@nestjs/common';
import { generateId } from 'better-auth';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateOpportunityInput } from './create-opportunity.pipe.js';

const opportunitySelect = {
  id: true,
  title: true,
  company: true,
  url: true,
  archivedAt: true,
  archiveReason: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.OpportunitySelect;

@Injectable()
export class OpportunitiesService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, input: CreateOpportunityInput) {
    return this.prisma.opportunity.create({
      data: { ...input, id: generateId(), userId },
      select: opportunitySelect,
    });
  }

  findAll(userId: string) {
    return this.prisma.opportunity.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: opportunitySelect,
    });
  }
}
