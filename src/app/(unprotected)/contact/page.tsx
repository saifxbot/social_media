import { Mail } from 'lucide-react';
import { ContactForm } from './ContactForm';

export const metadata = {
  title: 'Amanah | Contact',
};

// TODO(marketing): replace with the platform's real support inbox once one exists.
const CONTACT_EMAIL = 'hello@amanah.example';

export default function Page() {
  return (
    <main className="overflow-hidden">
      <section className="relative px-4 pb-12 pt-12 sm:pb-16 sm:pt-16">
        {/* Background gradient effects — matches Terms / Privacy */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-40 -top-40 h-80 w-80 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -right-40 top-20 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-4xl">
          {/* Header */}
          <div className="mb-12 text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-2">
              <span className="text-lg">📬</span>
              <span className="text-sm font-medium text-primary">We&apos;d love to hear from you</span>
            </div>
            <h1 className="mb-4 text-3xl font-bold sm:text-4xl lg:text-5xl">Contact Us</h1>
            <p className="mx-auto max-w-xl text-muted-foreground">
              Questions, feedback, or need a hand with something? Send us a message and we&apos;ll get back to you.
            </p>
          </div>

          {/* Content */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <section className="rounded-2xl border border-border bg-card p-6 sm:p-8 lg:col-span-3">
              <h2 className="mb-4 text-xl font-semibold text-primary">Send a message</h2>
              <ContactForm />
            </section>

            <section className="space-y-6 lg:col-span-2">
              <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Mail className="h-5 w-5" />
                </div>
                <h3 className="mb-1 font-semibold">Email us</h3>
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-sm text-primary hover:underline">
                  {CONTACT_EMAIL}
                </a>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 sm:p-8">
                <h3 className="mb-1 font-semibold">Response time</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  We typically reply within 1&ndash;2 business days.
                </p>
              </div>
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}
