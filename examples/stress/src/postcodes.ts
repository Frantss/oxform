// The postcode lookup. Each postcode is fetched once, so every validation run that reads it shares one request.

export type Lookup =
  | { status: 'pending' }
  | { status: 'known'; address: string }
  | { status: 'unknown' }
  | { status: 'failed' };

const lookups = new Map<string, Promise<Lookup>>();
const results = new Map<string, Lookup>();
const listeners = new Set<() => void>();

const settle = (postcode: string, lookup: Lookup) => {
  results.set(postcode, lookup);
  // A failed lookup is tried again by the next run.
  if (lookup.status === 'failed') lookups.delete(postcode);
  listeners.forEach(listener => listener());
  return lookup;
};

export const lookupPostcode = (postcode: string): Promise<Lookup> => {
  const key = postcode.trim().toUpperCase();
  const cached = lookups.get(key);
  if (cached) return cached;
  const lookup = fetch(`/api/postcodes/${encodeURIComponent(key)}`)
    .then(async response => {
      if (response.status === 404) return settle(key, { status: 'unknown' });
      if (!response.ok) return settle(key, { status: 'failed' });
      const { address } = (await response.json()) as { address: string };
      return settle(key, { status: 'known', address });
    })
    .catch(() => settle(key, { status: 'failed' }));
  lookups.set(key, lookup);
  settle(key, { status: 'pending' });
  return lookup;
};

/** The last result of a postcode, without a request. */
export const peekPostcode = (postcode: string): Lookup | undefined => results.get(postcode.trim().toUpperCase());

export const subscribePostcodes = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
