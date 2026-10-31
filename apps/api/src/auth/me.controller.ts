import { Controller, Get } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';

@Controller('me')
export class MeController {
  @Get()
  getCurrentUser(@Session() session: UserSession) {
    return { user: session.user };
  }
}
