import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { hashPassword } from '@/lib/auth/passwordHash';
import { sendSesEmail } from '@/lib/ses/sendSesEmail';
import crypto from 'crypto';

// GET list of pending applications
export async function GET(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    if (!user || !user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true },
    });

    if (!dbUser || dbUser.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const applications = await prisma.creatorApplication.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ success: true, applications });
  } catch (error) {
    console.error('Error fetching applications:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// POST to approve or reject
export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    if (!user || !user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true },
    });

    if (!dbUser || dbUser.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { applicationId, action } = body;

    if (!applicationId || !action || !['APPROVE', 'REJECT'].includes(action)) {
      return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
    }

    const application = await prisma.creatorApplication.findUnique({
      where: { id: applicationId },
    });

    if (!application) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    }

    if (application.status !== 'PENDING') {
      return NextResponse.json({ error: 'Application is already processed' }, { status: 400 });
    }

    if (action === 'REJECT') {
      const updated = await prisma.creatorApplication.update({
        where: { id: applicationId },
        data: { status: 'REJECTED' },
      });
      return NextResponse.json({ success: true, application: updated });
    }

    // Approve: Create User, generate password and mark application approved
    const tempPassword = crypto.randomBytes(6).toString('hex'); // 12-char alphanumeric password
    const hashedPassword = await hashPassword(tempPassword);

    const result = await prisma.$transaction(async (tx) => {
      // Create user
      const createdUser = await tx.user.create({
        data: {
          email: application.email,
          name: application.name,
          username: application.username,
          password: hashedPassword,
          mustChangePassword: true,
          role: 'USER', // Standard User role
        },
      });

      // Update application
      const updatedApp = await tx.creatorApplication.update({
        where: { id: applicationId },
        data: { status: 'APPROVED' },
      });

      return { createdUser, updatedApp };
    });

    // Send onboarding email
    const loginLink = `${process.env.URL || 'http://localhost:3000'}/login`;
    const emailHtml = `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 15px;">
        <h2 style="color: #10B981; margin-top: 0;">Welcome to Amanah!</h2>
        <p>Assalamu Alaikum <strong>${application.name}</strong>,</p>
        <p>Your content creator application has been approved by the administrators! Your account has been programmatically created with the following temporary credentials:</p>
        
        <div style="background-color: #f8fafc; padding: 15px; border-radius: 15px; margin: 20px 0; border: 1px solid #e2e8f0;">
          <p style="margin: 5px 0;"><strong>Email / Login ID:</strong> ${application.email}</p>
          <p style="margin: 5px 0;"><strong>Temporary Password:</strong> <code style="font-size: 1.1em; color: #0f172a; background: #e2e8f0; padding: 2px 6px; border-radius: 15px;">${tempPassword}</code></p>
        </div>

        <p style="color: #ef4444; font-weight: bold;">Note: You will be required to change your password immediately upon your first login.</p>

        <div style="margin: 25px 0; text-align: center;">
          <a href="${loginLink}" style="background-color: #10B981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 15px; font-weight: bold; display: inline-block;">Log In to Your Account</a>
        </div>

        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 12px; color: #64748b;">Best regards,<br/>The Amanah Team</p>
      </div>
    `;

    try {
      await sendSesEmail({
        to: application.email,
        subject: 'Welcome to Amanah: Creator Account Approved!',
        html: emailHtml,
      });
    } catch (emailErr) {
      console.error('Failed to send creator approval email:', emailErr);
    }

    return NextResponse.json({
      success: true,
      user: {
        id: result.createdUser.id,
        email: result.createdUser.email,
        username: result.createdUser.username,
      },
    });
  } catch (error: any) {
    console.error('Error approving application:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
