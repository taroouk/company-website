import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5180,
    strictPort: true,
    // Same origin as the page, so the refresh cookie needs no CORS setup.
    proxy: { "/api": "http://127.0.0.1:4100" },
  },
});
