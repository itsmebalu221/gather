import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/org/',
        '/admin',
        '/app',
        '/login',
        '/register',
        '/verify-email',
        '/reset-password',
        '/forgot-password',
        '/onboarding',
      ],
    },
    sitemap: `${process.env.WEB_ORIGIN || 'http://localhost:3000'}/sitemap.xml`,
  };
}
