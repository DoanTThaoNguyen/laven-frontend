import { useEffect, useRef, useState } from 'react';
import { getProductsPage } from '../../services/productService.js';

export default function useCatalogProducts(params) {
  const key = JSON.stringify(params);
  const currentKey = useRef(key);
  currentKey.current = key;
  const pending = useRef(null);
  const generation = useRef(0);
  const [state, setState] = useState({ key, products: [], loading: true });
  useEffect(() => {
    generation.current += 1;
    let active = true;
    pending.current = null;
    setState({ key, products: [], loading: true });
    getProductsPage(JSON.parse(key)).then(
      (page) => { if (active) setState({ ...page, key, loading: false }); },
      (error) => { if (active) setState({ key, products: [], loading: false, error }); },
    );
    return () => { active = false; generation.current += 1; };
  }, [key]);

  async function loadMore() {
    if (state.key !== key || state.loading || state.nextPage == null || pending.current?.key === key) return;
    const request = { key, generation: generation.current };
    pending.current = request;
    setState((s) => ({ ...s, moreLoading: true, moreError: null }));
    try {
      const page = await getProductsPage({ ...JSON.parse(key), page: state.nextPage });
      if (currentKey.current === key && generation.current === request.generation) setState((s) => ({ ...page, key, loading: false,
        products: [...new Map([...s.products, ...page.products].map((p) => [p.productId, p])).values()] }));
    } catch (moreError) {
      if (currentKey.current === key && generation.current === request.generation) setState((s) => ({ ...s, moreLoading: false, moreError }));
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }
  return { ...(state.key === key ? state : { products: [], loading: true }), loadMore };
}
