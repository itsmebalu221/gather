import { EventManage } from '@/components/events';
export default async function ManageEvent({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  return <EventManage id={eventId} />;
}
