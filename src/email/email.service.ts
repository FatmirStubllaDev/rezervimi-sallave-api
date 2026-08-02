import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

export type ReservationMailParams = {
  to: string;
  fullName: string;
  subject: string;
  roomName: string;
  title: string;
  date: string;
  timeRange: string;
  participants: number;
  statusLineSq: string;
  statusLineEn: string;
};

export type SentEmailResult = {
  to: string;
  subject: string;
  mode: 'smtp' | 'ethereal' | 'failed';
  messageId?: string;
  previewUrl?: string;
  error?: string;
};

export type OutboxItem = SentEmailResult & {
  id: string;
  createdAt: string;
  text: string;
};

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private mode: 'smtp' | 'ethereal' | 'none' = 'none';
  private ready: Promise<void> = Promise.resolve();
  private readonly outbox: OutboxItem[] = [];

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.ready = this.initTransporter();
  }

  getOutbox(limit = 30) {
    return this.outbox.slice(0, limit);
  }

  async send(
    to: string,
    subject: string,
    text: string,
    html?: string,
  ): Promise<SentEmailResult> {
    await this.ready;

    const from = this.config.get<string>(
      'SMTP_FROM',
      'MRRS <noreply@mrrs.app>',
    );

    if (!this.transporter) {
      const result: SentEmailResult = {
        to,
        subject,
        mode: 'failed',
        error: 'Email transporter not ready',
      };
      this.pushOutbox(result, text);
      this.logger.error(`Email failed (no transporter): ${to} — ${subject}`);
      return result;
    }

    try {
      const info = await this.transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
      });

      const previewUrl =
        this.mode === 'ethereal'
          ? nodemailer.getTestMessageUrl(info) || undefined
          : undefined;

      const result: SentEmailResult = {
        to,
        subject,
        mode: this.mode === 'ethereal' ? 'ethereal' : 'smtp',
        messageId: info.messageId,
        previewUrl: previewUrl || undefined,
      };

      this.pushOutbox(result, text);
      this.logger.log(
        `Email sent [${result.mode}] → ${to}: ${subject}` +
          (previewUrl ? ` | Preview: ${previewUrl}` : ''),
      );
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Send failed';
      const result: SentEmailResult = {
        to,
        subject,
        mode: 'failed',
        error: message,
      };
      this.pushOutbox(result, text);
      this.logger.error(`Email send error → ${to}: ${message}`);
      return result;
    }
  }

  async reservationEmail(
    params: ReservationMailParams,
  ): Promise<SentEmailResult> {
    const text = `I nderuar ${params.fullName},

${params.statusLineSq}

Titulli: ${params.title}
Salla: ${params.roomName}
Data: ${params.date}
Ora: ${params.timeRange}
Pjesëmarrës: ${params.participants}

---
Dear ${params.fullName},

${params.statusLineEn}

Title: ${params.title}
Room: ${params.roomName}
Date: ${params.date}
Time: ${params.timeRange}
Participants: ${params.participants}

Me respekt / Kind regards,
Meeting Room Reservation System (MRRS)`;

    const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#eef2f6;font-family:Segoe UI,Arial,sans-serif;color:#102033;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d7e0ea;">
        <tr>
          <td style="background:#0b1f33;padding:22px 28px;">
            <div style="color:#7dd3c7;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;">MRRS</div>
            <div style="color:#ffffff;font-size:22px;font-weight:600;margin-top:6px;">${escapeHtml(params.subject)}</div>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <p style="margin:0 0 12px;">I nderuar <strong>${escapeHtml(params.fullName)}</strong>,</p>
            <p style="margin:0 0 18px;color:#3d5163;">${escapeHtml(params.statusLineSq)}</p>
            <table width="100%" style="background:#f4f8fb;border-radius:12px;">
              <tr><td style="padding:10px 14px;font-size:14px;"><strong>Titulli</strong><br/>${escapeHtml(params.title)}</td></tr>
              <tr><td style="padding:10px 14px;font-size:14px;"><strong>Salla</strong><br/>${escapeHtml(params.roomName)}</td></tr>
              <tr><td style="padding:10px 14px;font-size:14px;"><strong>Data / Ora</strong><br/>${escapeHtml(params.date)} · ${escapeHtml(params.timeRange)}</td></tr>
              <tr><td style="padding:10px 14px;font-size:14px;"><strong>Pjesëmarrës</strong><br/>${params.participants}</td></tr>
            </table>
            <hr style="border:none;border-top:1px solid #e2eaf1;margin:24px 0;" />
            <p style="margin:0 0 12px;">Dear <strong>${escapeHtml(params.fullName)}</strong>,</p>
            <p style="margin:0;color:#3d5163;">${escapeHtml(params.statusLineEn)}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px 24px;color:#6b7c8c;font-size:12px;">
            Meeting Room Reservation System
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    return this.send(params.to, params.subject, text, html);
  }

  private async initTransporter() {
    const rawHost = this.config.get<string>('SMTP_HOST')?.trim() ?? '';
    // Allow pasting full URLs by mistake: "https://smtp..." or "://host"
    const host = rawHost
      .replace(/^https?:\/\//i, '')
      .replace(/^smtp:\/\//i, '')
      .replace(/^:\/\//, '')
      .split('/')[0]
      .trim();
    const user = this.config.get<string>('SMTP_USER')?.trim();
    const pass = this.config.get<string>('SMTP_PASS')?.trim();

    if (host && user && pass && !pass.includes('your_16_char_app_password')) {
      // Gmail app passwords are often pasted with spaces — strip them
      const password = pass.replace(/\s+/g, '');
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.config.get('SMTP_PORT', 587)),
        secure: false,
        requireTLS: true,
        auth: { user, pass: password },
      } satisfies SMTPTransport.Options);
      this.mode = 'smtp';
      this.logger.log(`SMTP email ready (${host} as ${user})`);
      return;
    }

    try {
      const testAccount = await nodemailer.createTestAccount();
      this.transporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
      this.mode = 'ethereal';
      this.logger.log(
        'Ethereal test SMTP ready — emails are real SMTP messages with preview URLs in logs/UI',
      );
      this.logger.log(`Ethereal user: ${testAccount.user}`);
    } catch (error) {
      this.mode = 'none';
      this.transporter = null;
      this.logger.error(
        `Could not init email transporter: ${
          error instanceof Error ? error.message : error
        }`,
      );
    }
  }

  private pushOutbox(result: SentEmailResult, text: string) {
    this.outbox.unshift({
      ...result,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      text,
    });
    if (this.outbox.length > 100) this.outbox.length = 100;
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
