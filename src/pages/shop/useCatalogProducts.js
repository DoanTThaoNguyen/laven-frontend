import { useInfiniteQuery } from '@tanstack/react-query';
import { getProductsPage } from '../../services/productService.js';
import { normalizeQueryParams } from '../../lib/queryClient.js';

export default function useCatalogProducts(params) {
  const normalized = normalizeQueryParams(params);
  const query = useInfiniteQuery({
    queryKey: ['public', 'products', 'page', normalized],
    queryFn: ({ pageParam = 0 }) => getProductsPage({ ...normalized, page: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage?.nextPage ?? undefined,
  });

  const pages = query.data?.pages ?? [];
  const products = [...new Map(pages.flatMap((page) => page.products ?? []).map((p) => [p.productId, p])).values()];
  const lastPage = pages.at(-1);

  return {
    products,
    total: pages[0]?.total ?? 0,
    nextPage: lastPage?.nextPage ?? null,
    loading: query.isPending,
    moreLoading: query.isFetchingNextPage,
    error: !query.isFetchNextPageError ? query.error : null,
    moreError: query.isFetchNextPageError ? query.error : null,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) {
        return query.fetchNextPage();
      }
    },
  };
}
