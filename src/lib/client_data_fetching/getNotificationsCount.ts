export async function getNotificationsCount({
  userId,
  archived = false,
}: {
  userId: string;
  archived?: boolean;
}) {
  const params = new URLSearchParams();
  if (archived) params.set('archived', 'true');
  const query = params.toString();
  const res = await fetch(`/api/users/${userId}/notifications/count${query ? `?${query}` : ''}`);

  if (!res.ok) throw new Error('Error fetching notifications count.');
  return (await res.json()) as number;
}
