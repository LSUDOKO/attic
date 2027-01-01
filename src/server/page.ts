/** Hosts of other companies that the page may talk to. Empty unless they are set up. */
export type Allowed = { signIn?: string; errors?: string };

export function policyFor({ signIn, errors }: Allowed): string {
  // What Clerk asks for: https://clerk.com/docs/security/clerk-csp
  const clerk = signIn ? { script: `https://${signIn} https://challenges.cloudflare.com https://*.protect.clerk.com`, connect: `https://${signIn} https://*.protect.clerk.com`, image: "https://img.clerk.com", frame: "https://challenges.cloudflare.com https://*.protect.clerk.com" } : null;
  const list = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");
  return [
    "default-src 'none'", list("script-src 'self'", clerk?.script), "style-src 'self' 'unsafe-inline'", "font-src 'self' data:", list("img-src 'self' data: blob:", clerk?.image),
    list("connect-src 'self'", clerk?.connect, errors && `https://${errors}`), "media-src 'self' blob:", "worker-src 'self' blob:", list("frame-src", clerk?.frame ?? "'none'"),
    "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
}

/** Builds the page once, at start-up, so every file can be sent with strict headers. */
export async function buildPage(allowed: Allowed = {}, site?: string): Promise<Map<string, Response>> {
  const build = await Bun.build({
    entrypoints: [new URL("../web/index.html", import.meta.url).pathname],
    minify: true, splitting: true, publicPath: "/", define: { "process.env.NODE_ENV": '"production"' },
  });
  const files = new Map<string, Response>();
  // The picture that other sites show beside a link. They want its whole address, so it has one only when the site knows its own.
  const share = `${site?.replace(/\/+$/, "")}/share.jpg`;
  files.set("/share.jpg", new Response(await Bun.file(new URL("../web/art/share.jpg", import.meta.url)).arrayBuffer(), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } }));
  for (const file of build.outputs) {
    const path = `/${file.path.replace(/^\.?\//, "")}`;
    const isPage = path.endsWith(".html");
    files.set(isPage ? "/" : path, new Response(isPage && site ? (await file.text()).replace("</title>", `</title><meta property="og:image" content="${Bun.escapeHTML(share)}"><meta name="twitter:card" content="summary_large_image">`) : await file.arrayBuffer(), {
      headers: {
        "content-type": file.type || "application/octet-stream",
        // Names of the other files change with their contents, so they can be kept for ever.
        "cache-control": isPage ? "no-cache" : "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", "permissions-policy": "camera=(), geolocation=(), microphone=(self)",
        ...(isPage && { "content-security-policy": policyFor(allowed), "x-frame-options": "DENY" }),
      },
    }));
  }
  return files;
}
