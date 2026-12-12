import { Module } from '@nestjs/common';
import { AccessTokenService } from './access-token.service.js';
import { PasswordService } from './password.service.js';

@Module({
  providers: [AccessTokenService, PasswordService],
  exports: [AccessTokenService, PasswordService],
})
export class CredentialsModule {}
