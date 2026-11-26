import { Injectable, NotFoundException } from '@nestjs/common';
import { generateId } from 'better-auth';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateResumeInput } from './pdf-file.pipe.js';

const resumeMetadataSelect = {
  id: true,
  fileName: true,
  fileSize: true,
  createdAt: true,
} satisfies Prisma.ResumeSelect;

@Injectable()
export class ResumesService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, input: CreateResumeInput) {
    return this.prisma.resume.create({
      data: {
        id: generateId(),
        userId,
        fileName: input.fileName,
        fileSize: input.content.length,
        content: input.content,
      },
      select: resumeMetadataSelect,
    });
  }

  findAll(userId: string) {
    return this.prisma.resume.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: resumeMetadataSelect,
    });
  }

  async findOne(userId: string, id: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId },
      select: resumeMetadataSelect,
    });

    if (!resume) {
      throw new NotFoundException('Resume not found');
    }

    return resume;
  }

  async download(userId: string, id: string) {
    const resume = await this.prisma.resume.findFirst({
      where: { id, userId },
      select: { fileName: true, content: true },
    });

    if (!resume) {
      throw new NotFoundException('Resume not found');
    }

    return resume;
  }

  async remove(userId: string, id: string) {
    const { count } = await this.prisma.resume.deleteMany({ where: { id, userId } });

    if (count === 0) {
      throw new NotFoundException('Resume not found');
    }
  }
}
