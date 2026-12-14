import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ok } from '../../common/api-response.js';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import { AdminService } from './admin.service.js';

@Roles('ADMIN')
@Controller('v1/admin')
export class AdminController {
  constructor(@Inject(AdminService) private readonly adminService: AdminService) {}

  @Get('overview')
  async getOverview() {
    return ok(await this.adminService.getOverview());
  }

  @Get('users')
  async listUsers(
    @Query('q') q?: string,
    @Query('role') role?: string,
    @Query('planTier') planTier?: string,
    @Query('status') status?: string,
  ) {
    return ok(await this.adminService.listUsers({ q, role, planTier, status }));
  }

  @Patch('users/:id')
  async updateUser(
    @Param('id') id: string,
    @Body() body: { role?: unknown; planTier?: unknown; status?: unknown; vipDays?: unknown },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return ok(await this.adminService.updateUser(actor.id, id, body ?? {}));
  }

  @Get('songs')
  async listSongs(
    @Query('q') q?: string,
    @Query('mood') mood?: string,
    @Query('vipOnly') vipOnly?: string,
  ) {
    return ok(await this.adminService.listSongs({ q, mood, vipOnly }));
  }

  @Post('songs')
  async createSong(@Body() body: Record<string, unknown>) {
    return ok(await this.adminService.createSong(body ?? {}));
  }

  @Patch('songs/:id')
  async updateSong(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return ok(await this.adminService.updateSong(id, body ?? {}));
  }

  @Delete('songs/:id')
  async deleteSong(@Param('id') id: string) {
    return ok(await this.adminService.deleteSong(id));
  }

  @Get('payments')
  async listPayments(@Query('status') status?: string) {
    return ok(await this.adminService.listPayments(status));
  }
}
