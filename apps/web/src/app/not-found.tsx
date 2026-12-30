import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="not-found">
      <span className="eyebrow">404 · A little off course</span>
      <h1>This page isn’t on the guest list.</h1>
      <p>It may have moved, or you may need an invitation.</p>
      <Link className="button primary" href="/">
        Back to Gather
      </Link>
    </main>
  );
}
