import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CredentialsModule } from '../credentials/credentials.module.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminSeeder } from './admin-seeder.js';
import { AdminUsersService } from './admin-users.service.js';
import { User, UserSchema } from './entities/user.schema.js';
import { MeController } from './me.controller.js';
import { MeService } from './me.service.js';
import { UserPresenter } from './user.presenter.js';
import { UsersRepository } from './users.repository.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    CredentialsModule,
  ],
  controllers: [MeController, AdminUsersController],
  providers: [
    UsersRepository,
    UserPresenter,
    MeService,
    AdminUsersService,
    AdminSeeder,
  ],
  exports: [UsersRepository, UserPresenter],
})
export class UsersModule {}
