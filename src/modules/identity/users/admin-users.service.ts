import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import {
  paginationResult,
  parseListQuery,
  type ListQueryConfig,
  type ListResult,
} from '../../../common/query/list-query.js';
import { toSlug } from '../../../common/utils/slug.js';
import { PasswordService } from '../credentials/password.service.js';
import type {
  AdminChangePasswordDto,
  CreateUserDto,
  UpdateUserDto,
} from './dto/users.dto.js';
import { UserPresenter, type UserResponse } from './user.presenter.js';
import { UsersRepository, type UserChanges } from './users.repository.js';

const USERS_QUERY: ListQueryConfig = {
  searchFields: ['name'],
  filterFields: {
    name: 'string',
    email: 'string',
    role: 'string',
    active: 'boolean',
    phone: 'string',
  },
  selectableFields: [
    'name',
    'slug',
    'email',
    'phone',
    'profileImage',
    'role',
    'active',
    'createdAt',
    'updatedAt',
  ],
};

interface ConflictMessages {
  name: string;
  email: string;
}

const CREATE_CONFLICTS: ConflictMessages = {
  name: 'name already exists',
  email: 'Email already exists',
};
const UPDATE_CONFLICTS: ConflictMessages = {
  name: 'Name already exists',
  email: 'E-Mail already exists',
};

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly presenter: UserPresenter,
  ) {}

  async list(
    query: Record<string, unknown>,
  ): Promise<ListResult<UserResponse>> {
    const listQuery = parseListQuery(query, USERS_QUERY);
    const { total, items } = await this.users.list(listQuery);
    return {
      results: items.length,
      paginationResult: paginationResult(
        total,
        listQuery.page,
        listQuery.limit,
      ),
      data: items.map((user) => this.presenter.present(user)),
    };
  }

  async get(id: string): Promise<{ data: UserResponse }> {
    const user = await this.users.findById(id);
    if (!user) {
      throw new ApiError(
        `No document For This id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: this.presenter.present(user) };
  }

  async create(dto: CreateUserDto): Promise<{ data: UserResponse }> {
    await this.assertUnique(dto.name, dto.email, CREATE_CONFLICTS);
    const user = await this.users.create({
      name: dto.name,
      slug: toSlug(dto.name),
      email: dto.email,
      phone: dto.phone,
      profileImage: dto.profileImage,
      role: dto.role,
      active: dto.active,
      passwordHash: await this.passwords.hash(dto.password),
    });
    return { data: this.presenter.present(user) };
  }

  async update(
    id: string,
    dto: UpdateUserDto,
  ): Promise<{ data: UserResponse }> {
    if (!(await this.users.findById(id))) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    await this.assertUnique(dto.name, dto.email, UPDATE_CONFLICTS, id);

    const changes: UserChanges = {};
    if (dto.name !== undefined) {
      changes.name = dto.name;
      changes.slug = toSlug(dto.name);
    }
    if (dto.email !== undefined) changes.email = dto.email;
    if (dto.phone !== undefined) changes.phone = dto.phone;
    if (dto.profileImage !== undefined) changes.profileImage = dto.profileImage;
    if (dto.role !== undefined) changes.role = dto.role;
    if (dto.active !== undefined) changes.active = dto.active;

    const user = await this.users.update(id, changes);
    if (!user) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: this.presenter.present(user) };
  }

  async delete(id: string): Promise<{ msg: string }> {
    if (!(await this.users.delete(id))) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { msg: 'document Deleted Successfully' };
  }

  /** The admin confirms with their own current password, then sets another user's. */
  async changePassword(
    adminId: string,
    dto: AdminChangePasswordDto,
  ): Promise<{ data: UserResponse }> {
    const admin = await this.users.findCredentialsById(adminId);
    const check = await this.passwords.verify(
      dto.currentPassword,
      admin?.passwordHash,
    );
    if (!admin || !check.valid) {
      throw RequestValidationException.field(
        'currentPassword',
        'E-Mail or password is wrong',
      );
    }
    const user = await this.users.setPassword(
      { email: dto.email },
      await this.passwords.hash(dto.newPassword),
      new Date(),
    );
    if (!user) {
      throw new ApiError(
        `No user found for this email: ${dto.email}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: this.presenter.present(user) };
  }

  private async assertUnique(
    name: string | undefined,
    email: string | undefined,
    messages: ConflictMessages,
    exceptId?: string,
  ): Promise<void> {
    if (name !== undefined && (await this.users.exists({ name }, exceptId))) {
      throw RequestValidationException.field('name', messages.name, {
        value: name,
      });
    }
    if (email !== undefined && (await this.users.exists({ email }, exceptId))) {
      throw RequestValidationException.field('email', messages.email, {
        value: email,
      });
    }
  }
}
