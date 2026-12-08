import 'server-only';
import { SendEmailCommand } from '@aws-sdk/client-ses';
import { sesClient } from './sesClient';
import { sendEmail as fallbackSendEmail, type EmailDeliveryStatus } from '../sendEmail';

export type { EmailDeliveryStatus };

export async function sendSesEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<'ses' | EmailDeliveryStatus> {
  if (sesClient) {
    try {
      const command = new SendEmailCommand({
        Destination: {
          ToAddresses: [to],
        },
        Message: {
          Body: {
            Html: {
              Charset: 'UTF-8',
              Data: html,
            },
          },
          Subject: {
            Charset: 'UTF-8',
            Data: subject,
          },
        },
        Source: process.env.SES_FROM_EMAIL || '"Amanah" <no-reply@amanah.com>',
      });

      await sesClient.send(command);
      console.log(`✅ Email sent via AWS SES to ${to}`);
      return 'ses';
    } catch (sesError) {
      console.error('⚠️ AWS SES sending failed, falling back to local SMTP/Nodemailer:', sesError);
    }
  }

  // Fallback to local SMTP/Nodemailer if AWS SES is not configured or fails
  return fallbackSendEmail({ to, subject, html });
}
