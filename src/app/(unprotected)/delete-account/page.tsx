import Link from 'next/link';

export const metadata = {
  title: 'Delete your Amanah account',
  description: 'How to request deletion of your Amanah account and data, with or without the app.',
};

export default function Page() {
  return (
    <main className="px-4 pb-16 pt-12 sm:pt-16">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="text-center">
          <h1 className="mb-4 text-3xl font-bold sm:text-4xl">Delete Your Amanah Account</h1>
          <p className="text-muted-foreground">
            You can ask us to delete your account and personal data at any time. Deletion is permanent and cannot be
            undone.
          </p>
        </div>

        <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="mb-4 text-xl font-semibold text-primary">Option 1: Delete from your account</h2>
          <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
            <li>
              Sign in at{' '}
              <Link href="/login" className="text-primary underline">
                amanah
              </Link>
              .
            </li>
            <li>Open Settings, then Account.</li>
            <li>Select &quot;Delete My Account&quot; and confirm.</li>
          </ol>
          <p className="mt-4 text-muted-foreground">You are signed out and your account is scheduled for deletion. You have 14 days to change your mind: sign in again and choose to keep it. After that, the account and everything tied to it is permanently deleted.</p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="mb-4 text-xl font-semibold text-primary">Option 2: Request deletion without signing in</h2>
          <p className="text-muted-foreground">
            If you can no longer sign in, email{' '}
            <a href="mailto:privacy@amanah.social?subject=Account%20deletion%20request" className="text-primary underline">
              privacy@amanah.social
            </a>{' '}
            from the email address on your account, with the subject &quot;Account deletion request&quot;. Include your
            username if you have one. We verify the request and complete it within 30 days. You can also use our{' '}
            <Link href="/contact" className="text-primary underline">
              contact page
            </Link>
            .
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
          <h2 className="mb-4 text-xl font-semibold text-primary">What happens to your data</h2>
          <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">Removed:</span> your name, email, username, profile and cover
              photos, bio, phone number, birth date, location, password, linked Google account and sign-in sessions, plus
              your followers, friends, blocks and interests.
            </li>
            <li>
              <span className="font-medium text-foreground">Hidden:</span> your posts, comments, videos, channels and
              marketplace listings are removed from the platform.
            </li>
            <li>
              <span className="font-medium text-foreground">Kept:</span> records of reports and moderation actions
              involving your account, which we retain without your personal details to keep the community safe and meet
              legal obligations.
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
