/**
 * Use this function when searching a user from a given
 * `search` query string parameter. The return type was explicitly
 * provided to stop prisma type-checking from complaining.
 *
 * @param search The search query string.
 * @returns filters based on the given search string
 */
export function searchUser(search: string) {
  const searchTerm = search.trim();
  return {
    OR: [
      {
        name: {
          contains: searchTerm,
          mode: 'insensitive' as const,
        },
      },
      {
        name: {
          startsWith: searchTerm,
          mode: 'insensitive' as const,
        },
      },
      {
        username: {
          startsWith: searchTerm,
          mode: 'insensitive' as const,
        },
      },
    ],
  };
}
