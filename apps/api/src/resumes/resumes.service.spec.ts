import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { ResumesService } from './resumes.service.js';
import { createPdf } from '../../test/fixtures/pdf.js';

describe('ResumesService database projection contracts', () => {
  const metadata = { id: true, fileName: true, fileSize: true, createdAt: true };
  let service: ResumesService;
  let resume: {
    create: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    findFirst: ReturnType<typeof vi.fn>;
    deleteMany: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    resume = {
      create: vi.fn().mockResolvedValue({ id: 'resume' }),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue({ id: 'resume' }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    };
    const module = await Test.createTestingModule({
      providers: [ResumesService, { provide: PrismaService, useValue: { resume } }],
    }).compile();
    service = module.get(ResumesService);
  });

  it('returns only metadata from creation and derives the byte count from content', async () => {
    const content = createPdf();

    await service.create('owner', { fileName: 'original.pdf', content });

    expect(resume.create).toHaveBeenCalledWith({
      data: { id: expect.any(String), userId: 'owner', fileName: 'original.pdf', fileSize: content.length, content },
      select: metadata,
    });
  });

  it('does not request binary content when listing metadata', async () => {
    await service.findAll('owner');

    expect(resume.findMany).toHaveBeenCalledWith({
      where: { userId: 'owner' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: metadata,
    });
  });

  it('does not request binary content when retrieving metadata', async () => {
    await service.findOne('owner', 'resume');

    expect(resume.findFirst).toHaveBeenCalledWith({ where: { id: 'resume', userId: 'owner' }, select: metadata });
  });

  it('requests binary content only for an owned download', async () => {
    await service.download('owner', 'resume');

    expect(resume.findFirst).toHaveBeenCalledWith({
      where: { id: 'resume', userId: 'owner' }, select: { fileName: true, content: true },
    });
  });

  it('deletes by owner without retrieving binary content', async () => {
    await service.remove('owner', 'resume');

    expect(resume.deleteMany).toHaveBeenCalledWith({ where: { id: 'resume', userId: 'owner' } });
    expect(resume.findFirst).not.toHaveBeenCalled();
  });
});
