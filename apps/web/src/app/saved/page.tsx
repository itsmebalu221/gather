import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SavedEvents } from '@/components/consumer/discovery';
import { EventSkeletons } from '@/components/consumer/cards';
export const metadata: Metadata = {
  title: 'Saved events',
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <Suspense fallback={<EventSkeletons />}>
      <SavedEvents />
    </Suspense>
  );
}
