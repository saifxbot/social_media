import { Feather } from '@/svg_components';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LegalBlock, LegalDocument } from './types';

const LINK_RE = /(https?:\/\/[^\s]+|[\w.+-]+@[\w-]+\.[\w.-]+)/g;

function linkify(text: string): ReactNode[] {
  return text.split(LINK_RE).map((part, i) => {
    if (i % 2 === 0) return part;
    const href = part.includes('@') && !part.startsWith('http') ? `mailto:${part}` : part;
    return (
      <a
        key={i}
        href={href}
        className="text-primary hover:underline"
        {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {part}
      </a>
    );
  });
}

function Blocks({ blocks }: { blocks: LegalBlock[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if (b.t === 'p')
          return (
            <p key={i} className="leading-relaxed">
              {linkify(b.text)}
            </p>
          );
        if (b.t === 'ul')
          return (
            <ul key={i} className="ml-4 list-disc space-y-2">
              {b.items.map((it, j) => (
                <li key={j}>{linkify(it)}</li>
              ))}
            </ul>
          );
        return (
          <div key={i} className="space-y-3">
            <h3 className="pt-2 text-base font-semibold text-foreground">{b.heading}</h3>
            <Blocks blocks={b.blocks} />
          </div>
        );
      })}
    </>
  );
}

export default function LegalPage({ doc, badge, icon }: { doc: LegalDocument; badge: string; icon: string }) {
  return (
    <main className="overflow-hidden">
      <section className="relative px-4 pb-12 pt-12 sm:pb-16 sm:pt-16">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-40 -top-40 h-80 w-80 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -right-40 top-20 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-4xl">
          <div className="mb-12 text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-2">
              <span className="text-lg">{icon}</span>
              <span className="text-sm font-medium text-primary">{badge}</span>
            </div>
            <h1 className="mb-4 text-3xl font-bold sm:text-4xl lg:text-5xl">{doc.title}</h1>
            <p className="text-muted-foreground">Last updated: {doc.updated}</p>
          </div>

          <div className="space-y-8">
            {doc.sections.map((s) => (
              <section
                key={s.heading}
                className={
                  s.note
                    ? 'rounded-2xl border border-primary/30 bg-primary/5 p-6 sm:p-8'
                    : 'rounded-2xl border border-border bg-card p-6 sm:p-8'
                }>
                <h2 className="mb-4 text-xl font-semibold text-primary">{s.heading}</h2>
                <div className="space-y-4 text-muted-foreground">
                  <Blocks blocks={s.blocks} />
                </div>
              </section>
            ))}
          </div>

          <div className="mt-12 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-6 py-3 text-sm font-medium text-primary transition-all hover:bg-primary/20">
              <Feather className="h-4 w-4 stroke-current" />
              Back to Home
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border px-4 py-8">
        <div className="mx-auto max-w-4xl text-center text-sm text-muted-foreground">
          <p>© {new Date().getFullYear()} Amanah. Your one-stop social world. All rights reserved. 🕌</p>
        </div>
      </footer>
    </main>
  );
}
