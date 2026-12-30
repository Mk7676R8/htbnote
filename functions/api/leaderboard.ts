export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL('/data/leaderboard.json', request.url);
  const res = await fetch(url.toString());
  if (!res.ok) {
    return new Response(JSON.stringify({ error: 'Leaderboard unavailable' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  const body = await res.text();
  return new Response(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=1800, s-maxage=21600',
    },
  });
};
