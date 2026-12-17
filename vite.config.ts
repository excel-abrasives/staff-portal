import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:4000", changeOrigin: false },
      "/media": { target: "http://localhost:4000", changeOrigin: false },
      "/images": { target: "http://localhost:3000", changeOrigin: false },
    },
  },
});
