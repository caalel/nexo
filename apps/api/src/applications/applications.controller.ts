import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { NoNulPipe } from '../common/no-nul.pipe.js';
import { BusinessOriginGuard } from '../common/business-origin.guard.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApplicationsService } from './applications.service.js';
import { ApplicationNotePipe, type ApplicationNoteInput } from './application-note.pipe.js';
import { ChangeApplicationStatusPipe, type ChangeApplicationStatusInput } from './change-application-status.pipe.js';
import { CreateApplicationPipe, type CreateApplicationInput } from './create-application.pipe.js';
import { UpdateApplicationPipe, type UpdateApplicationInput } from './update-application.pipe.js';
import { ApplicationResumePipe, type ApplicationResumeInput } from './application-resume.pipe.js';

@Controller('applications')
@UseGuards(BusinessOriginGuard)
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post()
  create(
    @Session() session: UserSession,
    @Body(new CreateApplicationPipe()) input: CreateApplicationInput,
  ) {
    return this.applications.create(session.user.id, input);
  }

  @Get()
  findAll(@Session() session: UserSession, @Query() query: Record<string, unknown>) {
    if (Object.keys(query).length > 0) {
      throw new BadRequestException('Query parameters are not accepted');
    }

    return this.applications.findAll(session.user.id);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.applications.findOne(session.user.id, id);
  }

  @Get(':id/timeline')
  findTimeline(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.applications.findTimeline(session.user.id, id);
  }

  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Body(new UpdateApplicationPipe()) input: UpdateApplicationInput,
  ) {
    return this.applications.update(session.user.id, id, input);
  }

  @Patch(':id/status')
  changeStatus(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Body(new ChangeApplicationStatusPipe()) input: ChangeApplicationStatusInput,
  ) {
    return this.applications.changeStatus(session.user.id, id, input);
  }

  @Patch(':id/resume')
  changeResume(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Body(new ApplicationResumePipe()) input: ApplicationResumeInput,
    @Headers('content-type') contentType: string | undefined,
  ) {
    if (contentType?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      throw new BadRequestException('Content-Type must be application/json');
    }

    return this.applications.changeResume(session.user.id, id, input);
  }

  @Post(':id/status/undo')
  @HttpCode(HttpStatus.OK)
  undoStatus(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.applications.undoStatus(session.user.id, id);
  }

  @Post(':id/notes')
  createNote(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Body(new ApplicationNotePipe()) input: ApplicationNoteInput,
  ) {
    return this.applications.createNote(session.user.id, id, input);
  }

  @Get(':id/notes')
  findNotes(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.applications.findNotes(session.user.id, id);
  }

  @Patch(':id/notes/:noteId')
  updateNote(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Param('noteId', new NoNulPipe()) noteId: string,
    @Body(new ApplicationNotePipe()) input: ApplicationNoteInput,
  ) {
    return this.applications.updateNote(session.user.id, id, noteId, input);
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeNote(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Param('noteId', new NoNulPipe()) noteId: string,
  ) {
    return this.applications.removeNote(session.user.id, id, noteId);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.applications.remove(session.user.id, id);
  }
}
