import { UserSummaryAfterSetUp } from '@/types/definitions';

export async function getUsers({ searchKeyword }: { searchKeyword: string }) {
  const searchParams = new URLSearchParams({ search: searchKeyword, mentionableOnly: 'true' });
  const res = await fetch(`/api/users-basic?${searchParams.toString()}`);

  if (!res.ok) throw new Error('Error fetching users to mention.');
  return (await res.json()) as UserSummaryAfterSetUp[];
}
