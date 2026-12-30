import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { MyBookings, MyTickets, MyPayments, Profile, AccountSettings } from '@/components/attendee';
import { Loading } from '@/components/ui';
export default async function AttendeeSection({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const map: Record<string, React.ReactNode> = {
    bookings: <MyBookings />,
    tickets: <MyTickets />,
    payments: <MyPayments />,
    profile: <Profile />,
    settings: <AccountSettings />,
  };
  if (!map[section]) notFound();
  return <Suspense fallback={<Loading />}>{map[section]}</Suspense>;
}
