import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.schema.js';
import { toSlug } from '../../../common/utils/slug.js';
import { PasswordService } from '../credentials/password.service.js';
import { UsersRepository } from './users.repository.js';

const STRONG_ENOUGH = /^(?=.*[A-Za-z])(?=.*\d).{5,}$/;

/** Creates the first admin from ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD (`npm run seed`). */
@Injectable()
export class AdminSeeder {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async run(): Promise<'created' | 'exists'> {
    if (await this.users.anyWithRole('admin')) return 'exists';

    const email = this.config
      .get('ADMIN_EMAIL', { infer: true })
      ?.trim()
      .toLowerCase();
    const password = this.config.get('ADMIN_PASSWORD', { infer: true });
    const name = this.config.get('ADMIN_NAME', { infer: true }) ?? 'admin';
    if (!email || !password)
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required');
    if (!STRONG_ENOUGH.test(password)) {
      throw new Error(
        'ADMIN_PASSWORD needs at least 5 characters with a letter and a number',
      );
    }
    if (await this.users.exists({ email }))
      throw new Error(`A user with ${email} already exists`);

    await this.users.create({
      name,
      slug: toSlug(name),
      email,
      role: 'admin',
      active: true,
      passwordHash: await this.passwords.hash(password),
    });
    return 'created';
  }
}
