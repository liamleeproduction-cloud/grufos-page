// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';

// https://astro.build/config
export default defineConfig({
  integrations: [react()],
  site: "https://grufos-29e52.web.app",
  images: {
    service: {
      // WebP and AVIF optimization
      formats: ['webp', 'avif'],
    },
  },
  output: 'static'
});
