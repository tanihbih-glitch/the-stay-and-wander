import { createHash } from "node:crypto";
import type { Express, Request, Response } from "express";

const SOURCE_PAGE = "/blog/ski-in-ski-out-hotels-2026-2027";
const SUBSCRIBER_TAG = "ski-2026-27";
const APPROVED_SIGNUPS = {
  "/blog/ski-in-ski-out-hotels-2026-2027": { pageTag: "ski-2026-27", interestTag: "" },
  "/blog/bali-hotel-price-index-2026": { pageTag: "bali-hotel-price-index-2026", interestTag: "bali" },
  "/blog/bangkok-hotel-price-index-2026": { pageTag: "bangkok-hotel-price-index-2026", interestTag: "bangkok" },
  "/blog/bangkok-airport-hotels-2026": { pageTag: "bangkok-airport-hotels-2026", interestTag: "bangkok" },
  "/blog/tokyo-vs-bangkok-2026": { pageTag: "tokyo-vs-bangkok-2026", interestTag: "tokyo-bangkok" },
  "/blog/seoul-food-price-index-2026": { pageTag: "seoul-food-price-index-2026", interestTag: "seoul" },
  "/blog/ho-chi-minh-city-hotel-price-index-2026": { pageTag: "ho-chi-minh-city-hotel-price-index-2026", interestTag: "hcmc" },
  "/blog/bangkok-vs-ho-chi-minh-city-2026": { pageTag: "bangkok-vs-ho-chi-minh-city-2026", interestTag: "hcmc" },
} as const;
type SignupSourcePage = keyof typeof APPROVED_SIGNUPS;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;

const attempts = new Map<string, { count: number; resetAt: number }>();

function normalizeServerPrefix(value: string | undefined) {
  return (value ?? "")
    .replace(/^https?:\/\//, "")
    .split(".")[0]
    .replace(/\/$/, "");
}

function getClientKey(req: Request) {
  return (req.ip || req.socket.remoteAddress || "unknown").replace(/^::ffff:/, "");
}

function isValidEmail(email: unknown): email is string {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isRateLimited(req: Request) {
  const now = Date.now();
  const key = getClientKey(req);
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  current.count += 1;
  return current.count > MAX_REQUESTS_PER_WINDOW;
}

function subscriberHash(email: string) {
  return createHash("md5").update(email.trim().toLowerCase()).digest("hex");
}

function normalizeSignupTimestamp(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString().replace(/\.\d{3}Z$/, "Z") : parsed.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function mailchimpErrorMessage(payload: { title?: unknown; detail?: unknown; errors?: Array<{ field?: unknown; message?: unknown }> }) {
  const title = typeof payload.title === "string" ? payload.title.toLowerCase() : "";
  const detail = typeof payload.detail === "string" ? payload.detail.toLowerCase() : "";
  const fields = (payload.errors ?? []).map(error => `${String(error.field ?? "")} ${String(error.message ?? "")}`.toLowerCase()).join(" ");
  const combined = `${title} ${detail} ${fields}`;

  if (combined.includes("member exists") || combined.includes("already a member") || combined.includes("already subscribed") || combined.includes("pending")) {
    return "You're already on the list. Check your inbox or spam for the confirmation.";
  }
  if (combined.includes("unsubscribed") || combined.includes("cleaned") || combined.includes("compliance") || combined.includes("forgotten email")) {
    return "We can't add this address automatically. Try another address or contact us.";
  }
  if (combined.includes("email_address") && (combined.includes("valid") || combined.includes("email"))) {
    return "Please enter a valid email address.";
  }
  return "We could not start the email confirmation. Please try again shortly.";
}

export function registerMailchimpSubscribeRoute(app: Express) {
  app.post("/api/subscribe", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");

    if (isRateLimited(req)) {
      res.setHeader("Retry-After", String(Math.ceil(WINDOW_MS / 1000)));
      res.status(429).json({ ok: false, message: "Too many attempts. Please try again later." });
      return;
    }

    const body = req.body as {
      email?: unknown;
      consent?: unknown;
      consentTimestamp?: unknown;
      sourcePage?: unknown;
      honeypot?: unknown;
    } | undefined;

    // A filled honeypot is treated as a harmless successful response so bots do not
    // receive a useful signal, while no contact is sent to Mailchimp.
    if (body?.honeypot) {
      res.status(200).json({ ok: true });
      return;
    }

    if (
      !isValidEmail(body?.email) ||
      body?.consent !== true ||
      typeof body?.sourcePage !== "string" || !(body.sourcePage in APPROVED_SIGNUPS)
    ) {
      res.status(400).json({ ok: false, message: "Please enter a valid email address and confirm consent." });
      return;
    }

    const apiKey = process.env.MAILCHIMP_API_KEY;
    const serverPrefix = normalizeServerPrefix(process.env.MAILCHIMP_SERVER_PREFIX);
    const audienceId = process.env.MAILCHIMP_AUDIENCE_ID;
    if (!apiKey || !serverPrefix || !audienceId) {
      res.status(503).json({ ok: false, message: "Signup is temporarily unavailable. Please try again shortly." });
      return;
    }

    const email = body.email.trim().toLowerCase();
    const signup = APPROVED_SIGNUPS[body.sourcePage as SignupSourcePage];
    const consentTimestamp = normalizeSignupTimestamp(body.consentTimestamp);
    const apiUrl = `https://${serverPrefix}.api.mailchimp.com/3.0/lists/${encodeURIComponent(audienceId)}/members/${subscriberHash(email)}`;
    const authHeaders = {
      Authorization: `Basic ${Buffer.from(`manus:${apiKey}`).toString("base64")}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    const tags = Array.from(new Set([signup.pageTag, signup.interestTag, `source:${body.sourcePage.slice(1)}`].filter(Boolean)));

    try {
      const response = await fetch(apiUrl, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          email_address: email,
          status_if_new: "pending",
          timestamp_signup: consentTimestamp,
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { title?: unknown; detail?: unknown; errors?: Array<{ field?: unknown; message?: unknown }> };
        console.warn("[Mailchimp subscribe] API rejected signup", { status: response.status, title: payload.title, detail: payload.detail, fields: payload.errors?.map(error => error.field) });
        res.status(502).json({ ok: false, message: mailchimpErrorMessage(payload) });
        return;
      }

      const tagResponse = await fetch(`${apiUrl}/tags`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ tags: tags.map(name => ({ name, status: "active" })) }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!tagResponse.ok) {
        const payload = await tagResponse.json().catch(() => ({})) as { title?: unknown; detail?: unknown; errors?: Array<{ field?: unknown; message?: unknown }> };
        console.warn("[Mailchimp subscribe] API rejected signup tags", { status: tagResponse.status, title: payload.title, detail: payload.detail, fields: payload.errors?.map(error => error.field) });
        res.status(502).json({ ok: false, message: mailchimpErrorMessage(payload) });
        return;
      }

      res.status(200).json({ ok: true });
    } catch {
      res.status(502).json({ ok: false, message: "We could not reach the email service. Please try again shortly." });
    }
  });
}

export const mailchimpSubscribeConstants = {
  sourcePage: SOURCE_PAGE,
  subscriberTag: SUBSCRIBER_TAG,
  approvedSources: Object.keys(APPROVED_SIGNUPS),
  maxRequestsPerWindow: MAX_REQUESTS_PER_WINDOW,
};
