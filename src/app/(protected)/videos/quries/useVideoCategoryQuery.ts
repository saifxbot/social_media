import { useQuery } from '@tanstack/react-query';

export function useVideoCategoryQuery(
  categoryOrOptions:
    | string
    | {
        category?: string;
        filter?: string;
        limit?: number;
        enabled?: boolean;
        page?: number;
        search?: string;
        type?: string;
      },
  maybeEnabled?: boolean,
) {
  let category: string | undefined;
  let filter: string | undefined;
  let limit = 10;
  let enabled = true;
  let page: number | undefined;
  let search: string | undefined;
  let type: string | undefined;

  if (typeof categoryOrOptions === 'string') {
    category = categoryOrOptions;
    enabled = maybeEnabled ?? true;
    limit = 6;
  } else {
    category = categoryOrOptions.category;
    filter = categoryOrOptions.filter;
    limit = categoryOrOptions.limit ?? 10;
    enabled = categoryOrOptions.enabled ?? true;
    page = categoryOrOptions.page;
    search = categoryOrOptions.search;
    type = categoryOrOptions.type;
  }

  return useQuery({
    queryKey: ['videos', { category, filter, limit, page, search, type }],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: String(limit) });
      if (category && category !== 'ALL') params.set('category', category);
      if (filter) params.set('filter', filter);
      if (page) params.set('page', String(page));
      if (search) params.set('search', search);
      if (type) params.set('type', type);
      const res = await fetch(`/api/videos?${params}`);
      if (!res.ok) throw new Error('Failed to load videos');
      return res.json();
    },
    staleTime: 60_000,
    enabled,
  });
}
