'use client';
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui', padding: 48, color: '#244e40' }}>
        <main>
          <h1>We couldn’t open your workspace.</h1>
          <p>Please try again. Your saved records are safe.</p>
          <button onClick={reset} style={{ padding: '12px 20px', marginTop: 20 }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
