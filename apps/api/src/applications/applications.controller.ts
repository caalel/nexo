import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ApplicationsService } from './applications.service.js';
import { CreateApplicationPipe, type CreateApplicationInput } from './create-application.pipe.js';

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
}
