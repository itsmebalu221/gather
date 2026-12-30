import { indexPage, siteOrigin, xmlEscape, xmlResponse } from '@/lib/sitemap';
export const dynamic = 'force-dynamic';
export async function GET() {
  const page = await indexPage(1);
  const pages = Math.ceil(page.meta.total / 1000);
  return xmlResponse(
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Array.from({ length: pages + 1 }, (_, i) => `<sitemap><loc>${xmlEscape(siteOrigin())}/sitemaps/${i}.xml</loc></sitemap>`).join('')}</sitemapindex>`,
  );
}
