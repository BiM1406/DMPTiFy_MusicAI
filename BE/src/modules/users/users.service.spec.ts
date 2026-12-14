import 'reflect-metadata';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_USER_ID } from '../../common/types/domain.types.js';
import { AppConfigModule, AppConfigService } from '../../config/env.config.js';
import { DatabaseModule } from '../../database/database.module.js';
import { DatabaseService } from '../../database/database.service.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthService } from '../auth/auth.service.js';
import { PasswordService } from '../auth/password.service.js';
import { UsersModule } from './users.module.js';
import { UsersService } from './users.service.js';

describe('UsersService & Auth Refresh Lifecycle', () => {
  let usersService: UsersService;
  let authService: AuthService;
  let passwordService: PasswordService;
  let database: DatabaseService;

  beforeEach(async () => {
    process.env.DB_MODE = 'memory';
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, DatabaseModule, AuthModule, UsersModule],
    })
      .overrideProvider(AppConfigService)
      .useValue(
        AppConfigService.fromRawEnv({
          DB_MODE: 'memory',
          NODE_ENV: 'test',
          JWT_SECRET: 'vitest-users-secret-2026-abcdef',
          JWT_EXPIRES_IN_SECONDS: '3600',
        }),
      )
      .compile();

    usersService = moduleRef.get(UsersService);
    authService = moduleRef.get(AuthService);
    passwordService = moduleRef.get(PasswordService);
    database = moduleRef.get(DatabaseService);
    await database.resetForTesting();
  });

  it('updates profile, validates avatar URL, changes password and rotates sessionVersion', async () => {
    const hash = await passwordService.hash('oldpass123');
    const user = await database.createUser({
      email: 'profile@dtu.edu.vn',
      fullName: 'Profile User',
      passwordHash: hash,
    });

    const loginRes = await authService.login({ email: 'profile@dtu.edu.vn', password: 'oldpass123' });
    expect(loginRes.refreshToken).toBeTruthy();

    const refreshed = await authService.refreshSession(loginRes.refreshToken);
    expect(refreshed.user.id).toBe(user.id);
    expect(refreshed.accessToken).toBeTruthy();

    const updatedProfile = await usersService.updateProfile(user.id, {
      fullName: 'Nguyễn Tuấn Đạt Updated',
      avatarUrl: 'https://example.com/avatar.png',
    });
    expect(updatedProfile.fullName).toBe('Nguyễn Tuấn Đạt Updated');
    expect(updatedProfile.avatarUrl).toBe('https://example.com/avatar.png');

    await expect(
      usersService.updateProfile(user.id, { avatarUrl: 'http://insecure.example.com/a.png' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      usersService.changePassword(user.id, { currentPassword: 'wrong', newPassword: 'newpass123' }),
    ).rejects.toThrow(UnauthorizedException);

    const changed = await usersService.changePassword(user.id, {
      currentPassword: 'oldpass123',
      newPassword: 'newpass1234',
    });
    expect(changed.accessToken).toBeTruthy();

    // Old refresh token is revoked because password change incremented sessionVersion
    await expect(authService.refreshSession(loginRes.refreshToken)).rejects.toThrow(UnauthorizedException);

    // New refresh token works
    const nextRefresh = await authService.refreshSession(changed.refreshToken);
    expect(nextRefresh.user.id).toBe(user.id);

    // Logout revokes sessions
    await authService.logout(user.id);
    await expect(authService.refreshSession(changed.refreshToken)).rejects.toThrow(UnauthorizedException);

    const billing = await usersService.getBillingHistory(DEMO_USER_ID);
    expect(Array.isArray(billing)).toBe(true);
  });
});
