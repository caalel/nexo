import { BadRequestException, Body, Controller, Get, Post, Query } from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { CreateOpportunityPipe, type CreateOpportunityInput } from './create-opportunity.pipe.js';
import { OpportunitiesService } from './opportunities.service.js';

@Controller('opportunities')
export class OpportunitiesController {
  constructor(private readonly opportunities: OpportunitiesService) {}

  @Post()
  create(
    @Session() session: UserSession,
    @Body(new CreateOpportunityPipe()) input: CreateOpportunityInput,
  ) {
    return this.opportunities.create(session.user.id, input);
  }

  @Get()
  findAll(@Session() session: UserSession, @Query() query: Record<string, unknown>) {
    if (Object.keys(query).length > 0) {
      throw new BadRequestException('Query parameters are not accepted');
    }

    return this.opportunities.findAll(session.user.id);
  }
}
