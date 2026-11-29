import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const proxyTarget = globalThis.process?.env?.VITE_API_PROXY || "http://localhost:5000";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: proxyTarget,
        changeOrigin: true,
      },
    },
  },
});
