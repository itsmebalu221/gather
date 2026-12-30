import { notFound } from 'next/navigation';
import '@fontsource/dm-serif-display/latin-400.css';
import '@fontsource/dm-serif-display/latin-400-italic.css';
import Studio from './studio';
export const metadata = { title: 'Ticket studio', robots: { index: false, follow: false } };
export default function TicketStudio() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <Studio />;
}
