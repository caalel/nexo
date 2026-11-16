import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApplicationsService } from './applications.service.js';
import { ChangeApplicationStatusPipe, type ChangeApplicationStatusInput } from './change-application-status.pipe.js';
import { CreateApplicationPipe, type CreateApplicationInput } from './create-application.pipe.js';
import { UpdateApplicationPipe, type UpdateApplicationInput } from './update-application.pipe.js';

@Controller('applications')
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
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.applications.findOne(session.user.id, id);
  }

  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body(new UpdateApplicationPipe()) input: UpdateApplicationInput,
  ) {
    return this.applications.update(session.user.id, id, input);
  }

  @Patch(':id/status')
  changeStatus(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body(new ChangeApplicationStatusPipe()) input: ChangeApplicationStatusInput,
  ) {
    return this.applications.changeStatus(session.user.id, id, input);
  }

  @Post(':id/status/undo')
  @HttpCode(HttpStatus.OK)
  undoStatus(@Session() session: UserSession, @Param('id') id: string) {
    return this.applications.undoStatus(session.user.id, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.applications.remove(session.user.id, id);
  }
}
