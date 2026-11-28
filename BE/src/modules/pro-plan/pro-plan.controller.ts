import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Put,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ok, type ApiResponse } from '../../common/api-response.js';
import {
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators.js';
import type {
  AuthenticatedUser,
  SubscriptionPlanRecord,
  UserSubscriptionRecord,
} from '../../common/types/domain.types.js';
import {
  ProPlanService,
  type ProCheckoutDto,
  type ProCheckoutResultDto,
  type ProHistoryDto,
  type ProPreferencesPayloadDto,
  type ProSandboxActivateDto,
  type ProSandboxActivateResultDto,
  type ProStatusDto,
  type UpdateProPreferencesDto,
} from './pro-plan.service.js';

@Controller('v1/pro')
export class ProPlanController {
  constructor(
    @Inject(ProPlanService) private readonly proPlanService: ProPlanService,
  ) {}

  @Public()
  @Get('plans')
  async listPlans(): Promise<ApiResponse<SubscriptionPlanRecord[]>> {
    const plans = await this.proPlanService.listPlans();
    return ok(plans);
  }

  @Public()
  @Get('status')
  async getStatus(
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<ApiResponse<ProStatusDto>> {
    const status = await this.proPlanService.getStatus(user?.id);
    return ok(status);
  }

  @Get('preferences')
  async getPreferences(
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<ApiResponse<ProPreferencesPayloadDto>> {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    const pref = await this.proPlanService.getPreferences(user.id);
    return ok(pref);
  }

  @Put('preferences')
  async updatePreferences(
    @Body() body: UpdateProPreferencesDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<ApiResponse<ProPreferencesPayloadDto>> {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    const pref = await this.proPlanService.updatePreferences(user.id, body);
    return ok(pref);
  }

  @Post('checkout')
  async checkout(
    @Body() body?: ProCheckoutDto,
    @CurrentUser() user?: AuthenticatedUser,
    @Req() req?: { ip?: string },
  ): Promise<ApiResponse<ProCheckoutResultDto>> {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    const result = await this.proPlanService.checkout(
      user.id,
      body,
      req?.ip || '127.0.0.1',
    );
    return ok(result);
  }

  @Post('sandbox/activate')
  async activateSandbox(
    @Body() body?: ProSandboxActivateDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<ApiResponse<ProSandboxActivateResultDto>> {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    const result = await this.proPlanService.activateSandbox(user.id, body);
    return ok(result);
  }

  @Get('history')
  async getHistory(
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<ApiResponse<ProHistoryDto>> {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    const history = await this.proPlanService.getHistory(user.id);
    return ok(history);
  }

  @Post('cancel')
  async cancelSubscription(
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<
    ApiResponse<{
      cancelledSubscription: UserSubscriptionRecord | null;
      status: ProStatusDto;
    }>
  > {
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }
    const result = await this.proPlanService.cancelSubscription(user.id);
    return ok(result);
  }
}
