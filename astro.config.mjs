import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import netlify from '@astrojs/netlify';

// Never replace a live site with forms configured for a preview or a missing widget.
// The secret and IP salt are function-only variables, not build inputs.
if (process.env.NETLIFY === 'true' && process.env.CONTEXT === 'production') {
  const siteKey = process.env.PUBLIC_TURNSTILE_SITE_KEY?.trim();
  if (!siteKey || /^[123]x0{12,}/.test(siteKey)) {
    throw new Error('A production Turnstile site key is required for this deploy.');
  }
}

export default defineConfig({
  site: 'https://loushvac303.com',
  adapter: netlify(),
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/admin/'),
      serialize(item) {
        const url = new URL(item.url);
        const pathname = url.pathname;
        if (pathname === '/') {
          item.priority = 1.0;
          item.changefreq = 'weekly';
        } else if (pathname.startsWith('/services/')) {
          item.priority = 0.8;
          item.changefreq = 'monthly';
        } else if (pathname.startsWith('/service-area/')) {
          item.priority = 0.7;
          item.changefreq = 'monthly';
        } else if (pathname === '/contact/') {
          item.priority = 0.5;
          item.changefreq = 'yearly';
        } else if (pathname === '/privacy/' || pathname === '/terms/') {
          item.priority = 0.3;
          item.changefreq = 'yearly';
        } else {
          item.priority = 0.6;
          item.changefreq = 'monthly';
        }
        return item;
      },
    }),
  ],
  output: 'static',
  vite: {
    define: { 'import.meta.env.LOUS_BUILD_CONTEXT': JSON.stringify(process.env.CONTEXT || 'local') },
    server: {
      allowedHosts: true,
    },
  },
});
