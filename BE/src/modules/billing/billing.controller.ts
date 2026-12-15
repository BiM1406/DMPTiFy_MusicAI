import { Body, Controller, Get, Inject, Post, Query, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ok, type ApiResponse } from '../../common/api-response.js';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators.js';
import type { AuthenticatedUser } from '../../common/types/domain.types.js';
import {
  BillingService,
  type CreateVnpayUrlDto,
  type CreateVnpayUrlResult,
  type VnpayIpnResponse,
  type VnpayReturnResult,
} from './billing.service.js';

@Controller('v1/payments/vnpay')
export class BillingController {
  constructor(@Inject(BillingService) private readonly billingService: BillingService) {}

  @Post('create-url')
  async createUrl(
    @Body() body: CreateVnpayUrlDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req?: { ip?: string },
  ): Promise<ApiResponse<CreateVnpayUrlResult>> {
    const result = await this.billingService.createPaymentUrl(
      body,
      user.id,
      req?.ip || '127.0.0.1',
    );
    return ok(result);
  }

  @Public()
  @Get('ipn')
  async handleIpn(@Query() query: Record<string, unknown>): Promise<VnpayIpnResponse> {
    return this.billingService.handleIpn(query);
  }

  @Public()
  @Get('return')
  handleReturn(
    @Query() query: Record<string, unknown>,
    @Req() req?: { headers?: Record<string, string | string[] | undefined> },
    @Res({ passthrough: true }) res?: Response,
  ): ApiResponse<VnpayReturnResult> | void {
    const acceptHeader = req?.headers?.accept;
    const accept = Array.isArray(acceptHeader) ? acceptHeader.join(',') : (acceptHeader ?? '');
    const format = typeof query.format === 'string' ? query.format.trim().toLowerCase() : '';
    const wantsHtmlRedirect = Boolean(res) && format !== 'json' && accept.includes('text/html');

    if (wantsHtmlRedirect && res) {
      res.redirect(302, this.billingService.buildFrontendReturnUrl(query));
      return;
    }

    return ok(this.billingService.handleReturn(query));
  }
}
