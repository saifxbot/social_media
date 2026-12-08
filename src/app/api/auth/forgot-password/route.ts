import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import crypto from 'crypto';
import nodemailer from 'nodemailer';

const TOKEN_EXPIRY_HOURS = 24;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { email },
    });

    // For security, we return success even if user doesn't exist
    // This prevents email enumeration
    if (!user) {
      return NextResponse.json(
        { message: 'If an account exists with this email, a reset link has been sent' },
        { status: 200 },
      );
    }

    // User must have a password set
    if (!user.password) {
      return NextResponse.json(
        { error: 'This account uses OAuth login. Please use your OAuth provider to sign in.' },
        { status: 400 },
      );
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    const expiresAt = new Date(Date.now() + TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);

    // Store token in VerificationToken table
    await prisma.verificationToken.create({
      data: {
        identifier: `reset_${email}`,
        token: resetTokenHash,
        expires: expiresAt,
      },
    });

    // Generate reset link
    const baseUrl = (process.env.AUTH_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000').replace(/\/$/, '');
    const resetLink = `${baseUrl}/reset-password?token=${resetToken}&email=${encodeURIComponent(email)}`;

    // Send email in development and production
    const subject = 'Reset Your Amanah Password';
    const htmlBody = `
      <table width="100%" border="0" cellspacing="20" cellpadding="0" style="max-width: 600px; margin: auto; border-radius: 15px; font-family: Helvetica, Arial, sans-serif;">
        <tr>
          <td align="center" style="padding: 10px 0px; font-size: 22px; font-weight: bold;">
            Reset Your Password
          </td>
        </tr>
        <tr>
          <td align="center" style="padding: 20px 0; color: #666;">
            You requested a password reset for your Amanah account. Click the button below to reset your password.
          </td>
        </tr>
        <tr>
          <td align="center" style="padding: 20px 0;">
            <table border="0" cellspacing="0" cellpadding="0">
              <tr>
                <td align="center" style="border-radius: 15px; background-color: #8B5CF6;">
                  <a href="${resetLink}" target="_blank" style="font-size: 16px; font-family: Helvetica, Arial, sans-serif; color: white; text-decoration: none; border-radius: 15px; padding: 12px 30px; display: inline-block; font-weight: bold;">
                    Reset Password
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding: 20px 0; color: #999; font-size: 12px; border-top: 1px solid #eee;">
            <p>This link expires in ${TOKEN_EXPIRY_HOURS} hours for security reasons.</p>
            <p>If you didn't request a password reset, you can ignore this email.</p>
            <p>For security, never share this link with anyone else.</p>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding: 20px 0; color: #999; font-size: 12px;">
            <p>© 2026 Amanah. All rights reserved.</p>
          </td>
        </tr>
      </table>
    `;

    // Always log the link in development for easy testing
    if (process.env.NODE_ENV === 'development') {
      console.log('\n========================================');
      console.log('🔐 PASSWORD RESET LINK FOR:', email);
      console.log('🔗 Click this link to reset password:');
      console.log(resetLink);
      console.log('========================================\n');
    }

    // Send email via Gmail SMTP
    const gmailUser = process.env.GMAIL_USER;
    const gmailPass = process.env.GMAIL_APP_PASSWORD;

    if (!gmailUser || !gmailPass) {
      console.error('⚠️  GMAIL_USER / GMAIL_APP_PASSWORD not set. Password reset email was not sent.');
      return NextResponse.json({ error: 'Email service is not configured. Please contact support.' }, { status: 503 });
    }

    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });

      await transporter.sendMail({
        from: `"Amanah" <${gmailUser}>`,
        to: email,
        subject,
        html: htmlBody,
      });

      console.log(`✅ Password reset email sent to ${email}`);
    } catch (mailError: any) {
      console.error('Failed to send password reset email:', mailError);
      return NextResponse.json(
        { error: `Failed to send email: ${mailError?.message ?? 'Unknown SMTP error'}` },
        { status: 502 },
      );
    }

    return NextResponse.json(
      { message: 'If an account exists with this email, a reset link has been sent' },
      { status: 200 },
    );
  } catch (error) {
    console.error('Forgot password error:', error);
    return NextResponse.json({ error: 'An error occurred. Please try again later.' }, { status: 500 });
  }
}
