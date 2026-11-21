/** CORS + JSON replies shared by the browser-facing Edge Functions. */

// Only these sites may call the functions from a browser.
export const ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://fiqigroup2026-dev.github.io',
  'https://fiqigroup.vercel.app',
  'https://fiqigroup.org',
  'https://www.fiqigroup.org',
];

export function cors(origin: string | null) {
  const allow = origin && ORIGINS.includes(origin) ? origin : ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

export function reply(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
