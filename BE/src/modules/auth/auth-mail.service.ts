import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import type { OtpPurpose } from '@prisma/client';
import { AppConfigService } from '../../config/env.config.js';

@Injectable()
export class AuthMailService {
  private readonly logger = new Logger(AuthMailService.name);
  private readonly transport;

  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {
    const { host, port, secure, user, pass } = config.smtp;
    this.transport = nodemailer.createTransport({
      host, port, secure, requireTLS: !secure, auth: { user, pass },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    });
  }

  assertConfigured() {
    if (!this.config.smtp.enabled) {
      throw new ServiceUnavailableException({ code: 'SMTP_UNAVAILABLE', message: 'Dịch vụ gửi email chưa được cấu hình.' });
    }
  }

  async sendOtp(to: string, otp: string, purpose: OtpPurpose, expires: number) {
    const subject = purpose === 'REGISTER' ? 'Xác thực email' : 'Đặt lại mật khẩu';
    await this.send(to, subject, `Mã của bạn: ${otp}. Hết hạn sau ${expires} giây. Không chia sẻ mã này.`,
      `<p>Mã của bạn</p><p style="font-size:30px;letter-spacing:6px"><strong>${otp}</strong></p><p>Mã hết hạn sau ${expires} giây. Không chia sẻ mã này.</p>`);
  }

  async passwordChanged(to: string) {
    const message = 'Mật khẩu DMPTiFy của bạn vừa được thay đổi. Nếu bạn không thực hiện thao tác này, hãy đặt lại mật khẩu.';
    await this.send(to, 'Mật khẩu đã được thay đổi', message, `<p>${message}</p>`);
  }

  private async send(to: string, subject: string, text: string, html: string) {
    this.assertConfigured();
    try {
      await this.transport.sendMail({
        from: { name: this.config.smtp.fromName, address: this.config.smtp.fromEmail },
        to, subject: `${subject} · DMPTiFy`, text: `DMPTiFy\n\n${text}`,
        html: `<div lang="vi" style="font:16px system-ui;color:#102a25"><h1 style="color:#096b55">DMPTiFy</h1><h2>${subject}</h2>${html}</div>`,
      });
    } catch {
      this.logger.warn('Không gửi được email xác thực qua SMTP.');
      throw new ServiceUnavailableException({ code: 'EMAIL_DELIVERY_FAILED', message: 'Không gửi được email. Vui lòng thử lại.' });
    }
  }
}
