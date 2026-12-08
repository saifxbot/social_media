import nodemailer from 'nodemailer';

export type EmailDeliveryStatus = 'smtp' | 'logged';

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<EmailDeliveryStatus> {
  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;

  if (!gmailUser || !gmailPass) {
    console.warn(`⚠️ GMAIL_USER or GMAIL_APP_PASSWORD is not set. Email "${subject}" to ${to} was not sent.`);
    // Dev only: bodies include signup OTPs — never log outside development.
    if (process.env.NODE_ENV === 'development') {
      console.info(`[dev] Email not sent — content:\nTo: ${to}\nSubject: ${subject}\nContent:\n${html}`);
    }
    return 'logged';
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });

  await transporter.sendMail({
    from: `"Amanah" <${gmailUser}>`,
    to,
    subject,
    html,
  });

  console.log(`✅ Email sent successfully to ${to}`);
  return 'smtp';
}
