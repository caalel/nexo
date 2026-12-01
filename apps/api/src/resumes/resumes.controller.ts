import { BadRequestException, Controller, Delete, Get, Header, HttpCode, Param, Post, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { NoNulPipe } from '../common/no-nul.pipe.js';
import { BusinessOriginGuard } from '../common/business-origin.guard.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { MAX_RESUME_SIZE, PdfFilePipe, type CreateResumeInput } from './pdf-file.pipe.js';
import { ResumesService } from './resumes.service.js';

@Controller('resumes')
@UseGuards(BusinessOriginGuard)
export class ResumesController {
  constructor(private readonly resumes: ResumesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', {
    // Multer defaults to memory storage when neither dest nor storage is supplied.
    limits: { fileSize: MAX_RESUME_SIZE, files: 1, fields: 0, parts: 1 },
    defParamCharset: 'utf8',
    preservePath: true,
  }))
  create(
    @Session() session: UserSession,
    @UploadedFile(new PdfFilePipe()) input: CreateResumeInput,
  ) {
    return this.resumes.create(session.user.id, input);
  }

  @Get()
  findAll(@Session() session: UserSession, @Query() query: Record<string, unknown>) {
    if (Object.keys(query).length > 0) {
      throw new BadRequestException('Query parameters are not accepted');
    }

    return this.resumes.findAll(session.user.id);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.resumes.findOne(session.user.id, id);
  }

  @Get(':id/download')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    const resume = await this.resumes.download(session.user.id, id);
    const content = Buffer.from(resume.content);
    // RFC 8187 keeps untrusted names out of the header syntax; strip control characters for clients.
    // eslint-disable-next-line no-control-regex -- Response headers must not contain control characters.
    const fileName = resume.fileName.replace(/[\u0000-\u001f\u007f]/g, '_');
    const encodedName = encodeURIComponent(fileName).replace(/['()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );

    return new StreamableFile(content, {
      type: 'application/pdf',
      disposition: `attachment; filename="resume.pdf"; filename*=UTF-8''${encodedName}`,
      length: content.length,
    });
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.resumes.remove(session.user.id, id);
  }
}
