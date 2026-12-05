// Public origin of the site, without a trailing slash. NEXTAUTH_URL is set per environment on Vercel.
export const SITE_URL = (process.env.NEXTAUTH_URL ?? 'https://decar.io')
  .replace(/^\uFEFF/, '')
  .trim()
  .replace(/\/+$/, '')
