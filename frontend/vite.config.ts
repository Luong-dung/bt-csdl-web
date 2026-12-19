import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const securityHeaders = {
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
};

export default defineConfig({
    plugins: [react()],
    server: { headers: securityHeaders },
    preview: { headers: securityHeaders },
});
