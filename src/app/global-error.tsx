'use client';

import { Poppins } from 'next/font/google';

const poppins = Poppins({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html>
      <body className={poppins.className}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100vh',
            gap: '16px',
          }}>
          <h2 style={{ fontSize: '24px', fontWeight: 600 }}>Something went wrong</h2>
          <pre
            style={{
              background: '#fee2e2',
              padding: '16px',
              borderRadius: '8px',
              fontSize: '12px',
              maxWidth: '600px',
              overflow: 'auto',
            }}>
            {process.env.NODE_ENV === 'development' ? error.message : 'An unexpected error occurred.'}
            {error.digest ? `\nDigest: ${error.digest}` : ''}
          </pre>
          <button
            onClick={reset}
            style={{
              padding: '8px 24px',
              borderRadius: '8px',
              background: '#2563eb',
              color: '#fff',
              border: 'none',
              cursor: 'pointer',
              fontSize: '14px',
            }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
