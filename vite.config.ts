import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";

// Serve over HTTPS when local certificates exist (see scripts/setup-https.sh).
// mkcert puts certs in .cert/ as localhost.pem / localhost-key.pem.
function httpsConfig(): { key: Buffer; cert: Buffer } | undefined {
  const dir = path.resolve(import.meta.dirname, ".cert");
  const key = path.join(dir, "localhost-key.pem");
  const cert = path.join(dir, "localhost.pem");
  if (fs.existsSync(key) && fs.existsSync(cert)) {
    return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
  }
  return undefined;
}

export default defineConfig(({ mode }) => {
  const https = httpsConfig();
  if (!https && mode !== "production") {
    console.warn(
      "\n[ethtarium] No TLS certs in .cert/ — falling back to HTTP.\n" +
        "            Run `npm run setup-https` to generate localhost certificates with mkcert.\n"
    );
  }
  return {
    plugins: [react()],
    server: {
      port: 3000,
      strictPort: true,
      https,
      host: "localhost",
    },
    preview: {
      port: 3000,
      https,
      host: "localhost",
    },
    build: {
      outDir: "dist",
      sourcemap: true,
    },
    resolve: {
      extensions: [".tsx", ".ts", ".jsx", ".js", ".json"],
    },
  };
});
