import { Body, Controller, Post } from '@nestjs/common';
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
}
