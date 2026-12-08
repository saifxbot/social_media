import { sendEmail } from '@/lib/sendEmail';
import type { AdvertiserMemberRole } from '@prisma/client';

export function appBaseUrl() {
  return (
    process.env.AUTH_URL ||
    process.env.NEXTAUTH_URL ||
    process.env.URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://localhost:3000'
  ).replace(/\/$/, '');
}

export function advertiserInviteUrl(token: string) {
  return `${appBaseUrl()}/ads-manager/invite/${token}`;
}

export async function sendAdvertiserMemberInviteEmail(params: {
  to: string;
  businessName: string;
  role: AdvertiserMemberRole;
  invitedByName: string;
  token: string;
}) {
  const { to, businessName, role, invitedByName, token } = params;
  const link = advertiserInviteUrl(token);
  const roleLabel = role === 'EDITOR' ? 'Editor' : role === 'OWNER' ? 'Owner' : 'Viewer';

  return sendEmail({
    to,
    subject: `You're invited to ${businessName} on Amanah Ads`,
    html: `
      <div style="font-family: system-ui, -apple-system, Segoe UI, sans-serif; line-height: 1.5; color: #111;">
        <h2 style="margin: 0 0 12px;">Join ${escapeHtml(businessName)} on Amanah Ads</h2>
        <p style="margin: 0 0 12px;">
          <strong>${escapeHtml(invitedByName)}</strong> invited you as
          <strong>${roleLabel}</strong> on their advertiser account.
        </p>
        <p style="margin: 0 0 16px;">
          With this role you can open <strong>Ads Manager</strong> and
          ${role === 'VIEWER' ? 'view campaigns and reports' : 'help manage campaigns'}.
        </p>
        <p style="margin: 0 0 20px;">
          <a href="${link}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:10px 16px;border-radius:15px;font-weight:600;">
            Accept invite
          </a>
        </p>
        <p style="margin: 0 0 8px; font-size: 13px; color: #555;">
          If you don’t have an Amanah account yet, create one with <strong>${escapeHtml(to)}</strong>,
          then open this link again while logged in.
        </p>
        <p style="margin: 0; font-size: 12px; color: #777;">Or copy this link:<br/>${link}</p>
      </div>
    `,
  });
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
