import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import { AccessTokenService } from '../credentials/access-token.service.js';
import { PasswordService } from '../credentials/password.service.js';
import type { ChangeMyPasswordDto, UpdateMyDataDto } from './dto/users.dto.js';
import { UserPresenter, type UserResponse } from './user.presenter.js';
import { UsersRepository, type UserChanges } from './users.repository.js';

/** The signed-in user's own account (`/users`). Every query is scoped to the caller's id. */
@Injectable()
export class MeService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: AccessTokenService,
    private readonly presenter: UserPresenter,
  ) {}

  async getMyData(userId: string): Promise<{ data: UserResponse }> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new ApiError(
        `No document For This id : ${userId}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: this.presenter.present(user) };
  }

  async updateMyData(
    userId: string,
    dto: UpdateMyDataDto,
  ): Promise<{ data: UserResponse }> {
    if (dto.email && (await this.users.exists({ email: dto.email }, userId))) {
      throw RequestValidationException.field('email', 'E-Mail already exists', {
        value: dto.email,
      });
    }
    const changes: UserChanges = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (dto.email !== undefined) changes.email = dto.email;
    if (dto.phone !== undefined) changes.phone = dto.phone;
    if (dto.profileImage !== undefined) changes.profileImage = dto.profileImage;

    const user = await this.users.update(userId, changes);
    if (!user) {
      throw new ApiError(
        `No document For This Id : ${userId}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: this.presenter.present(user) };
  }

  async updateMyPassword(
    userId: string,
    dto: ChangeMyPasswordDto,
  ): Promise<{ data: UserResponse; token: string }> {
    const found = await this.users.findCredentialsById(userId);
    const check = await this.passwords.verify(
      dto.currentPassword,
      found?.passwordHash,
    );
    if (!found || !check.valid) {
      throw RequestValidationException.field(
        'currentPassword',
        'E-Mail or password is wrong',
      );
    }
    const user = await this.users.setPassword(
      { id: userId },
      await this.passwords.hash(dto.newPassword),
      new Date(),
    );
    if (!user) {
      throw new ApiError(
        `No document For This Id : ${userId}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return {
      data: this.presenter.present(user),
      token: this.tokens.issue(user._id),
    };
  }

  async deactivate(userId: string): Promise<{ message: string }> {
    await this.users.update(userId, { active: false });
    return { message: 'Deactivated Success' };
  }
}
