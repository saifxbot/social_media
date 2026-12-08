import crypto from 'crypto';
import prisma from '@/lib/prisma/prisma';
import { sendEmail, type EmailDeliveryStatus } from '@/lib/sendEmail';
import { getRedisQueue } from '@/lib/redis/redisQueue';

export const OTP_EXPIRY_MINUTES = 10;
const OTP_IDENTIFIER_PREFIX = 'signup_otp_';

function otpIdentifier(email: string): string {
  return `${OTP_IDENTIFIER_PREFIX}${email.toLowerCase()}`;
}

function generateOtpCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function hashOtp(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export async function checkOtpRateLimit(
  key: string,
  limit: number,
  windowSec: number,
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const redis = getRedisQueue();
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSec);
  }
  if (count > limit) {
    const ttl = await redis.ttl(key);
    return { allowed: false, retryAfter: ttl > 0 ? ttl : windowSec };
  }
  return { allowed: true };
}

export async function createAndSendSignupOtp(email: string, name?: string | null): Promise<EmailDeliveryStatus> {
  const identifier = otpIdentifier(email);
  const code = generateOtpCode();
  const tokenHash = hashOtp(code);
  const expires = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  // Only one outstanding code per email at a time
  await prisma.verificationToken.deleteMany({ where: { identifier } });
  await prisma.verificationToken.create({ data: { identifier, token: tokenHash, expires } });

  const greetingName = name?.trim() || 'there';
  const subject = 'Verify your Amanah account';
  const html = `
    <table width="100%" border="0" cellspacing="20" cellpadding="0" style="max-width: 600px; margin: auto; border-radius: 15px; font-family: Helvetica, Arial, sans-serif;">
      <tr>
        <td align="center" style="padding: 10px 0px; font-size: 22px; font-weight: bold;">
          Confirm your email
        </td>
      </tr>
      <tr>
        <td align="center" style="padding: 10px 0; color: #666;">
          Hi ${greetingName}, use the code below to verify your Amanah account.
        </td>
      </tr>
      <tr>
        <td align="center" style="padding: 10px 0 30px;">
          <span style="display:inline-block; padding: 16px 32px; border-radius: 12px; background-color: #8B5CF6; color: white; font-size: 32px; font-weight: bold; letter-spacing: 8px;">
            ${code}
          </span>
        </td>
      </tr>
      <tr>
        <td style="padding: 20px 0; color: #999; font-size: 12px; border-top: 1px solid #eee;">
          <p>This code expires in ${OTP_EXPIRY_MINUTES} minutes.</p>
          <p>If you didn't create an Amanah account, you can ignore this email.</p>
        </td>
      </tr>
      <tr>
        <td align="center" style="padding: 20px 0; color: #999; font-size: 12px;">
          <p>© 2026 Amanah. All rights reserved.</p>
        </td>
      </tr>
    </table>
  `;

  return sendEmail({ to: email, subject, html });
}

export async function verifySignupOtp(email: string, code: string): Promise<{ success: boolean; error?: string }> {
  const identifier = otpIdentifier(email);
  const tokenHash = hashOtp(code);

  const record = await prisma.verificationToken.findUnique({
    where: { identifier_token: { identifier, token: tokenHash } },
  });

  if (!record) {
    return { success: false, error: 'Invalid verification code' };
  }

  if (record.expires < new Date()) {
    await prisma.verificationToken.delete({ where: { identifier_token: { identifier, token: tokenHash } } });
    return { success: false, error: 'Verification code has expired. Please request a new one.' };
  }

  await prisma.verificationToken.delete({ where: { identifier_token: { identifier, token: tokenHash } } });
  await prisma.user.update({ where: { email }, data: { emailVerified: new Date() } });

  return { success: true };
}
