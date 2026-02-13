'use server';

import qs from 'query-string';

const BASE_URL = process.env.COINGECKO_BASE_URL ?? 'https://api.coingecko.com/api/v3';
const API_KEY = process.env.COINGECKO_API_KEY;

export async function fetcher<T>(
  endpoint: string,
  params?: QueryParams,
  revalidate = 60,
): Promise<T> {
  const cleanEndpoint = endpoint.replace(/^\/+/, '');

  const isProApi = BASE_URL.includes('pro-api.coingecko.com');

  const url = qs.stringifyUrl(
    {
      url: `${BASE_URL}/${cleanEndpoint}`,
      query: {
        ...(params ?? {}),
        // Demo keys are passed via query param on the public API.
        ...(!isProApi && API_KEY ? { x_cg_demo_api_key: API_KEY } : {}),
      },
    },
    { skipEmptyString: true, skipNull: true },
  );

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  // For CoinGecko "demo" keys, the safest method is the query param.
  // Some endpoints may also accept the demo header.
  if (API_KEY && !isProApi) {
    headers['x-cg-demo-api-key'] = API_KEY;
  }

  if (API_KEY && isProApi) {
    headers['x-cg-pro-api-key'] = API_KEY;
  }

  const response = await fetch(url, {
    headers,
    next: { revalidate },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    let errorBody: CoinGeckoErrorBody = {};

    try {
      errorBody = text ? (JSON.parse(text) as CoinGeckoErrorBody) : {};
    } catch {
      // ignore
    }

    throw new Error(
      `API Error: ${response.status}: ${errorBody.error || response.statusText} url=${url} body=${text.slice(0, 200)}`,
    );
  }

  return response.json();
}

export async function getPools(
  id: string,
  network?: string | null,
  contractAddress?: string | null,
): Promise<PoolData> {
  const fallback: PoolData = {
    id: '',
    address: '',
    name: '',
    network: '',
  };

  if (network && contractAddress) {
    try {
      const poolData = await fetcher<{ data: PoolData[] }>(
        `/onchain/networks/${network}/tokens/${contractAddress}/pools`,
      );

      return poolData.data?.[0] ?? fallback;
    } catch (error) {
      console.log(error);
      return fallback;
    }
  }

  try {
    const poolData = await fetcher<{ data: PoolData[] }>('/onchain/search/pools', { query: id });

    return poolData.data?.[0] ?? fallback;
  } catch {
    return fallback;
  }
}
