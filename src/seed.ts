import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { AdminSeeder } from './modules/identity/users/admin-seeder.js';

/** `npm run seed` (after `npm run build`): creates the first admin, once. */
async function seed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const result = await app.get(AdminSeeder).run();
    console.log(
      result === 'created'
        ? 'Admin created'
        : 'An admin already exists: nothing to do',
    );
  } finally {
    await app.close();
  }
}

seed().catch((error: unknown) => {
  console.error('Seed failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
