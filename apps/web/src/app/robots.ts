import type { MetadataRoute } from 'next'

import { SITE_URL } from '@/lib/site-url'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Private, per-user or internal pages
      disallow: ['/admin', '/api', '/dashboard', '/comparisons', '/studio'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
