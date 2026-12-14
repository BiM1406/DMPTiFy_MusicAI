import 'reflect-metadata';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ROLES_KEY } from '../../common/decorators/auth.decorators.js';
import { DEMO_USER_ID } from '../../common/types/domain.types.js';
import { AppConfigModule, AppConfigService } from '../../config/env.config.js';
import { DatabaseModule } from '../../database/database.module.js';
import { DatabaseService } from '../../database/database.service.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { AdminController } from './admin.controller.js';
import { AdminModule } from './admin.module.js';
import { AdminService } from './admin.service.js';

describe('AdminModule & RolesGuard', () => {
  let adminService: AdminService;
  let adminController: AdminController;
  let rolesGuard: RolesGuard;
  let database: DatabaseService;

  beforeEach(async () => {
    process.env.DB_MODE = 'memory';
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, DatabaseModule, AdminModule],
      providers: [RolesGuard, Reflector],
    })
      .overrideProvider(AppConfigService)
      .useValue(
        AppConfigService.fromRawEnv({
          DB_MODE: 'memory',
          NODE_ENV: 'test',
        }),
      )
      .compile();

    adminService = moduleRef.get(AdminService);
    adminController = moduleRef.get(AdminController);
    rolesGuard = moduleRef.get(RolesGuard);
    database = moduleRef.get(DatabaseService);
    await database.resetForTesting();
  });

  it('requires ADMIN role metadata on AdminController and blocks USER role in RolesGuard', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, AdminController);
    expect(roles).toEqual(['ADMIN']);

    const denyCtx = {
      getHandler: () => adminController.getOverview,
      getClass: () => AdminController,
      switchToHttp: () => ({ getRequest: () => ({ user: { id: DEMO_USER_ID, role: 'USER' } }) }),
    } as never;
    expect(() => rolesGuard.canActivate(denyCtx)).toThrow(ForbiddenException);

    const allowCtx = {
      getHandler: () => adminController.getOverview,
      getClass: () => AdminController,
      switchToHttp: () => ({ getRequest: () => ({ user: { id: 'admin-1', role: 'ADMIN' } }) }),
    } as never;
    expect(rolesGuard.canActivate(allowCtx)).toBe(true);
  });

  it('returns overview metrics and supports full Song & User CRUD safely', async () => {
    const adminUser = await database.createUser({
      email: 'admin-test@dmptify.vn',
      fullName: 'Admin Tester',
      role: 'ADMIN',
      planTier: 'VIP',
    });

    const createdSong = await adminService.createSong({
      title: 'Bài Hát Thử Nghiệm',
      artist: 'DMPTiFy Artist',
      album: 'Test Album',
      duration: 195,
      audioUrl: 'https://www.youtube.com/watch?v=abCdeFg1234',
      coverUrl: '/covers/cover-1.svg',
      mood: 'chill',
      bpm: 88,
      isVipOnly: true,
    });
    expect(createdSong.title).toBe('Bài Hát Thử Nghiệm');
    expect(createdSong.isVipOnly).toBe(true);

    const updatedSong = await adminService.updateSong(createdSong.id, {
      title: 'Bài Hát Đã Sửa',
      isVipOnly: false,
    });
    expect(updatedSong.title).toBe('Bài Hát Đã Sửa');
    expect(updatedSong.isVipOnly).toBe(false);

    const overview = await adminService.getOverview();
    expect(overview.stats.totalSongs).toBe(6);
    expect(overview.stats.totalUsers).toBeGreaterThanOrEqual(2);

    const updatedListener = await adminService.updateUser(adminUser.id, DEMO_USER_ID, {
      planTier: 'VIP',
      vipDays: 30,
      status: 'ACTIVE',
    });
    expect(updatedListener.planTier).toBe('VIP');

    await expect(
      adminService.updateUser(adminUser.id, adminUser.id, { status: 'SUSPENDED' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      adminService.updateUser(adminUser.id, adminUser.id, { role: 'USER' }),
    ).rejects.toThrow(BadRequestException);

    const deleted = await adminService.deleteSong(createdSong.id);
    expect(deleted.deleted).toBe(true);
  });
});
