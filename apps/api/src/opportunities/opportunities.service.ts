import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { generateId } from 'better-auth';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateOpportunityInput } from './create-opportunity.pipe.js';
import type { ArchiveOpportunityInput } from './archive-opportunity.pipe.js';
import type { UpdateOpportunityInput } from './update-opportunity.pipe.js';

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

  async archive(userId: string, id: string, input: ArchiveOpportunityInput) {
    // Check the archive state in the update so concurrent requests cannot overwrite it.
    const [opportunity] = await this.prisma.opportunity.updateManyAndReturn({
      where: { id, userId, archivedAt: null },
      data: { archivedAt: new Date(), archiveReason: input.archiveReason },
      select: opportunitySelect,
    });

    if (opportunity) {
      return opportunity;
    }

    const existing = await this.prisma.opportunity.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Opportunity not found');
    }

    throw new ConflictException('Opportunity is already archived');
  }

  async reopen(userId: string, id: string) {
    const [opportunity] = await this.prisma.opportunity.updateManyAndReturn({
      where: { id, userId, archivedAt: { not: null } },
      data: { archivedAt: null, archiveReason: null },
      select: opportunitySelect,
    });

    if (opportunity) {
      return opportunity;
    }

    const existing = await this.prisma.opportunity.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Opportunity not found');
    }

    throw new ConflictException('Opportunity is already open');
  }

  async remove(userId: string, id: string) {
    const { count } = await this.prisma.opportunity.deleteMany({
      where: { id, userId },
    });

    if (count === 0) {
      throw new NotFoundException('Opportunity not found');
    }
  }

  async update(userId: string, id: string, input: UpdateOpportunityInput) {
    const [opportunity] = await this.prisma.opportunity.updateManyAndReturn({
      where: { id, userId, archivedAt: null },
      data: input,
      select: opportunitySelect,
    });

    if (opportunity) {
      return opportunity;
    }

    const existing = await this.prisma.opportunity.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Opportunity not found');
    }

    throw new ConflictException('Opportunity is archived');
  }
}
