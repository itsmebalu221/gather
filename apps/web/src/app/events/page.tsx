import { Suspense } from 'react';
import { Discovery } from '@/components/public';
import { Loading } from '@/components/ui';
export const metadata = { title: 'Discover events' };
export default function Events() {
  return (
    <Suspense fallback={<Loading />}>
      <Discovery />
    </Suspense>
  );
}
