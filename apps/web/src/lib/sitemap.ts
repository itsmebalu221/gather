export const xmlEscape = (value: string) =>
  value.replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
  );
export const siteOrigin = () => process.env.WEB_ORIGIN || 'http://localhost:3000';
export async function indexPage(page: number) {
  const response = await fetch(
    `${process.env.API_INTERNAL_URL || 'http://localhost:4000'}/api/v1/public-index?page=${page}`,
    { cache: 'no-store', signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok) throw new Error('Public index unavailable');
  return response.json();
}
export const xmlResponse = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>${body}`, {
    headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=300' },
  });
