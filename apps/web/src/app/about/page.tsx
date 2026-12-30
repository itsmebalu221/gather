import Link from 'next/link';
import { PublicShell } from '@/components/public';
export const metadata = { title: 'Our story' };
export default function About() {
  return (
    <PublicShell>
      <main className="prose-page">
        <span className="eyebrow">A LITTLE MORE TOGETHER</span>
        <h1>
          Good things happen
          <br />
          when we make room.
        </h1>
        <p>
          For a new idea. For an unfamiliar face. For a conversation that goes somewhere unexpected.
        </p>
        <p>
          Gather is built around a simple belief: bringing people together should feel as thoughtful
          as the experience itself. We help curious people find their next experience, and help
          organizers give their ideas a home.
        </p>
        <h2>For the people behind the moments.</h2>
        <p>
          A workshop for twelve. A conference for hundreds. A community that starts with a shared
          interest. One workspace brings your events, team, tickets, and finances together so you
          can focus on your people.
        </p>
        <Link className="button primary" href="/events">
          Find your next experience
        </Link>
      </main>
    </PublicShell>
  );
}
