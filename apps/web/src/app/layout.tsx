import '@fontsource/metropolis/latin-400.css';
import '@fontsource/metropolis/latin-500.css';
import '@fontsource/metropolis/latin-600.css';
import '@fontsource/metropolis/latin-700.css';
import '@fontsource/metropolis/latin-800.css';
import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import './globals.css';
import './consumer.css';
import './living-canvas.css';
import './clarity.css';
export const metadata: Metadata = {
  metadataBase: new URL(process.env.WEB_ORIGIN || 'http://localhost:3000'),
  title: { default: 'Gather — Make room for great experiences', template: '%s · Gather' },
  description:
    'Thoughtful events. Meaningful connections. Discover experiences and run your events with Gather.',
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers();
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
