import { indexPage, siteOrigin, xmlEscape, xmlResponse } from '@/lib/sitemap';
export const dynamic = 'force-dynamic';
export async function GET(_request: Request, { params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  if (!/^\d+\.xml$/.test(page)) return new Response('Not found', { status: 404 });
  const id = Number(page.slice(0, -4));
  let paths: string[];
  if (id === 0) paths = ['', '/events', '/pricing', '/about', '/contact'];
  else {
    const data = await indexPage(id);
    if (!data.data.length) return new Response('Not found', { status: 404 });
    paths = [
      ...data.data.map((e: any) => `/events/${e.slug}`),
      ...new Set<string>(data.data.map((e: any) => `/organizations/${e.organization.slug}`)),
    ];
  }
  return xmlResponse(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((path) => `<url><loc>${xmlEscape(siteOrigin() + path)}</loc></url>`).join('')}</urlset>`,
  );
}
