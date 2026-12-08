import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { sendEmail } from '@/lib/sendEmail';
import { normalizeChannelCategory } from '@/lib/channel/normalizeChannelCategory';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { auth, errorResponse } = await requireAdminPermission(req, 'content.view');
  if (errorResponse) return errorResponse;
  const adminId = auth!.admin.id;

  try {

    const requestId = parseInt(params.id, 10);
    if (isNaN(requestId)) return NextResponse.json({ error: 'Invalid request id' }, { status: 400 });

    const channelRequest = await prisma.channelRequest.findUnique({ where: { id: requestId } });
    if (!channelRequest) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    if (channelRequest.status !== 'PENDING') {
      return NextResponse.json({ error: 'Request is no longer pending' }, { status: 400 });
    }

    // Check handle isn't taken yet (race condition guard)
    const takenHandle = await prisma.channel.findUnique({ where: { handle: channelRequest.handle } });
    if (takenHandle) {
      await prisma.channelRequest.update({
        where: { id: requestId },
        data: {
          status: 'REJECTED',
          reviewedAt: new Date(),
          reviewedBy: adminId,
          rejectionReason: 'Handle already taken',
        },
      });
      return NextResponse.json({ error: 'Handle is already taken; request rejected.' }, { status: 409 });
    }

    const handle = channelRequest.handle.toLowerCase();

    // Create the channel and mark request approved in a transaction
    const channel = await prisma.$transaction(async (tx) => {
      const created = await tx.channel.create({
        data: {
          ownerId: channelRequest.userId,
          name: channelRequest.name,
          handle,
          about: channelRequest.about,
          category: normalizeChannelCategory(channelRequest.category),
          avatar: channelRequest.avatarUrl,
          banner: channelRequest.bannerUrl,
          moderationStatus: 'ACTIVE',
        },
      });
      await tx.subscription.upsert({
        where: {
          channelId_userId: { channelId: created.id, userId: channelRequest.userId },
        },
        create: { channelId: created.id, userId: channelRequest.userId },
        update: {},
      });
      await tx.channelRequest.update({
        where: { id: requestId },
        data: { status: 'APPROVED', reviewedAt: new Date(), reviewedBy: adminId },
      });
      return created;
    });

    // Fetch user email to send confirmation notification
    const requestUser = await prisma.user.findUnique({
      where: { id: channelRequest.userId },
      select: { email: true },
    });

    if (requestUser?.email) {
      try {
        await sendEmail({
          to: requestUser.email,
          subject: 'Your Amanah Channel Has Been Approved!',
          html: `
                        <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 15px;">
                            <h2 style="color: #10B981; margin-top: 0;">Congratulations!</h2>
                            <p>Your request to create the channel <strong>${channel.name}</strong> (@${
                              channel.handle
                            }) has been approved by the administrators.</p>
                            <p>You can now manage your channel on Amanah.</p>
                            <div style="margin: 20px 0;">
                                <a href="${process.env.URL || 'http://localhost:3000'}/channels/${
                                  channel.handle
                                }" style="background-color: #10B981; color: white; padding: 10px 20px; text-decoration: none; border-radius: 15px; font-weight: bold; display: inline-block;">View Channel</a>
                            </div>
                            <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                            <p style="font-size: 12px; color: #64748b;">Best regards,<br/>The Amanah Team</p>
                        </div>
                    `,
        });
      } catch (emailErr) {
        console.error('Failed to send approval email:', emailErr);
      }
    }

    return NextResponse.json({ success: true, channel: { id: channel.id, handle: channel.handle } });
  } catch (error) {
    console.error('Error approving channel request:', error);
    return NextResponse.json({ error: 'Failed to approve request' }, { status: 500 });
  }
}
