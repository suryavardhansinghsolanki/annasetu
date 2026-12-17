/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "og-card.svg", "robots.txt", "sitemap.xml"],
      manifest: {
        name: "AnnaSetu — Hyperlocal Surplus Food Rescue",
        short_name: "AnnaSetu",
        description:
          "Verified surplus food rescue connecting hotels, weddings and cafeterias with shelters inside safe time windows.",
        theme_color: "#166534",
        background_color: "#f8faf8",
        display: "standalone",
        start_url: "/",
        lang: "en",
        icons: [
          {
            src: "/favicon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/robots\.txt$/, /^\/sitemap\.xml$/],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/test/setup.ts",
    css: false,
  },
});
