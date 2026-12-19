import { env } from "cloudflare:workers";
import type { APIRoute } from "astro";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { Prefs, Resume } from "@/lib/resume";

/** A header value for `filename*`: RFC 5987 also needs ' ( ) * escaped, which encodeURIComponent leaves. */
const rfc5987 = (text: string) =>
  encodeURIComponent(text).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/**
 * The resume or cover letter as a PDF, printed by Cloudflare's headless Chrome
 * (Browser Run) from the editor page itself, on the paper from Settings.
 *
 * A browser's own print dialog picks its paper and margins: iOS Safari ignores
 * the `@page` size and prints on US Letter, so a resume that fills an A4 page
 * came out as two. Printing here gives every device the page the editor measured.
 */
export const GET: APIRoute = async ({ params, request, url, locals }) => {
  const user = locals.user;
  if (!user) {
    return new Response("Sign in first", { status: 401 });
  }
  const row = await db.query.application.findFirst({
    columns: { id: true, company: true, resume: true },
    where: and(
      eq(schema.application.id, params.id ?? ""),
      eq(schema.application.userId, user.id),
    ),
  });
  if (!row) {
    return new Response("Not found", { status: 404 });
  }
  const profile = await db.query.profile.findFirst({
    columns: { prefs: true },
    where: eq(schema.profile.userId, user.id),
  });
  const { paper } = Prefs.parse(profile?.prefs ?? {});
  const letter = url.searchParams.get("doc") === "letter";

  const page = new URL(`/resumes/${row.id}`, url.origin);
  if (letter) {
    page.searchParams.set("tab", "letter");
  }
  // The browser opens the page as this user. Cookies are bound to this site only.
  const cookies = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim().split("="))
    .filter(([name]) => name)
    .map(([name, ...value]) => ({
      name,
      value: value.join("="),
      url: url.origin,
      // Chrome drops a `__Secure-` cookie (better-auth's name on https) unless it is set as secure.
      secure: url.protocol === "https:",
    }));

  const pdf = await env.BROWSER.quickAction("pdf", {
    url: page.href,
    cookies,
    // The page is rendered on the server, so without scripts it prints exactly that.
    setJavaScriptEnabled: false,
    gotoOptions: { waitUntil: "load" },
    waitForSelector: { selector: "#doc-panel" },
    // Always the latest saved edits.
    cacheTTL: 0,
    pdfOptions: {
      format: paper,
      preferCSSPageSize: true,
      printBackground: true,
    },
  });
  if (!pdf.ok) {
    console.error("Browser Run PDF failed", pdf.status, await pdf.text());
    return new Response("Couldn't make the PDF. Try again.", { status: 502 });
  }

  const name = Resume.parse(row.resume).basics.name || "Resume";
  const file = `${name} - ${letter ? "Cover letter" : "Resume"} - ${row.company}.pdf`;
  return new Response(pdf.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename*=UTF-8''${rfc5987(file)}`,
      "cache-control": "private, no-store",
    },
  });
};
