import { Module, type NestModule } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { PrismaService } from './prisma/prisma.service.js';
import { createAuth, getAuthOptions } from './auth/auth.js';
import { MeController } from './auth/me.controller.js';
import { OpportunitiesModule } from './opportunities/opportunities.module.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { ResumesModule } from './resumes/resumes.module.js';

@Module({
  imports: [
    PrismaModule,
    OpportunitiesModule,
    ApplicationsModule,
    ResumesModule,
    AuthModule.forRootAsync({
      imports: [PrismaModule],
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => ({
        auth: createAuth(prisma),
        disableTrustedOriginsCors: true,
      }),
    }),
  ],
  controllers: [AppController, MeController],
  providers: [AppService],
})
export class AppModule implements NestModule {
  constructor(private readonly adapterHost: HttpAdapterHost) {}

  configure() {
    this.adapterHost.httpAdapter.enableCors({
      origin: getAuthOptions().trustedOrigins,
      methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      credentials: true,
    });
  }
}
