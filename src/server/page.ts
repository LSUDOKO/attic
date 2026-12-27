/** Builds the page once, at start-up, so every file can be sent with strict headers. */
export async function buildPage(connectTo: string[] = []): Promise<Map<string, Response>> {
  const build = await Bun.build({
    entrypoints: [new URL("../web/index.html", import.meta.url).pathname],
    minify: true, splitting: true, publicPath: "/", define: { "process.env.NODE_ENV": '"production"' },
  });
  const also = connectTo.join(" ");
  const policy = [
    "default-src 'none'", `script-src 'self' ${also}`, "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", `img-src 'self' data: blob: ${also && "https://img.clerk.com"}`,
    `connect-src 'self' ${also}`, "media-src 'self' blob:", "worker-src 'self' blob:", `frame-src ${also || "'none'"}`, "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
  const files = new Map<string, Response>();
  for (const file of build.outputs) {
    const path = `/${file.path.replace(/^\.?\//, "")}`;
    const isPage = path.endsWith(".html");
    files.set(isPage ? "/" : path, new Response(await file.arrayBuffer(), {
      headers: {
        "content-type": file.type || "application/octet-stream",
        // Names of the other files change with their contents, so they can be kept for ever.
        "cache-control": isPage ? "no-cache" : "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "permissions-policy": "camera=(), geolocation=(), microphone=(self)",
        ...(isPage && { "content-security-policy": policy, "x-frame-options": "DENY" }),
      },
    }));
  }
  return files;
}
