import { Injectable, Logger } from '@nestjs/common';
import nodemailer from 'nodemailer';
import type { OtpPurpose } from '@prisma/client';
import { loadMergedProcessEnv } from '../../config/env.config.js';
import { ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class AuthMailService {
  private readonly env = loadMergedProcessEnv();
  private readonly logger = new Logger(AuthMailService.name);
  private readonly transport = nodemailer.createTransport({
    host: this.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(this.env.SMTP_PORT || 587),
    secure: this.env.SMTP_SECURE === 'true',
    requireTLS: this.env.SMTP_SECURE !== 'true',
    auth: { user: this.env.SMTP_USER || '', pass: this.env.SMTP_PASS || '' },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
  });

  assertConfigured() {
    if (!this.env.SMTP_USER || !this.env.SMTP_PASS) {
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
        from: { name: this.env.SMTP_FROM_NAME || 'DMPTiFy', address: this.env.SMTP_FROM_EMAIL || this.env.SMTP_USER! },
        to, subject: `${subject} · DMPTiFy`, text: `DMPTiFy\n\n${text}`,
        html: `<div lang="vi" style="font:16px system-ui;color:#102a25"><h1 style="color:#096b55">DMPTiFy</h1><h2>${subject}</h2>${html}</div>`,
      });
    } catch {
      this.logger.warn('Không gửi được email xác thực qua SMTP.');
      throw new ServiceUnavailableException({ code: 'EMAIL_DELIVERY_FAILED', message: 'Không gửi được email. Vui lòng thử lại.' });
    }
  }
}
