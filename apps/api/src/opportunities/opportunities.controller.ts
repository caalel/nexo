import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { NoNulPipe } from '../common/no-nul.pipe.js';
import { BusinessOriginGuard } from '../common/business-origin.guard.js';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { CreateOpportunityPipe, type CreateOpportunityInput } from './create-opportunity.pipe.js';
import { OpportunitiesService } from './opportunities.service.js';
import { ArchiveOpportunityPipe, type ArchiveOpportunityInput } from './archive-opportunity.pipe.js';
import { UpdateOpportunityPipe, type UpdateOpportunityInput } from './update-opportunity.pipe.js';

@Controller('opportunities')
@UseGuards(BusinessOriginGuard)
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

  @Patch(':id/archive')
  archive(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Body(new ArchiveOpportunityPipe()) input: ArchiveOpportunityInput,
  ) {
    return this.opportunities.archive(session.user.id, id, input);
  }

  @Patch(':id/reopen')
  reopen(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.opportunities.reopen(session.user.id, id);
  }

  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id', new NoNulPipe()) id: string,
    @Body(new UpdateOpportunityPipe()) input: UpdateOpportunityInput,
  ) {
    return this.opportunities.update(session.user.id, id, input);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Session() session: UserSession, @Param('id', new NoNulPipe()) id: string) {
    return this.opportunities.remove(session.user.id, id);
  }
}
