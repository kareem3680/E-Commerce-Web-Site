import { Module } from '@nestjs/common';
import { EmailModule } from '../../../shared/email/email.module.js';
import { CredentialsModule } from '../credentials/credentials.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { GoogleIdTokenVerifier } from './google-id-token.verifier.js';
import { LegacyJwtAuthProvider } from './legacy-jwt-auth.provider.js';
import { RolesPolicy } from './roles.policy.js';

@Module({
  imports: [UsersModule, CredentialsModule, EmailModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    GoogleIdTokenVerifier,
    LegacyJwtAuthProvider,
    RolesPolicy,
  ],
})
export class AuthModule {}
