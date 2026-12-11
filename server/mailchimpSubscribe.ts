import type { Express, Request, Response as ExpressResponse } from "express";
import { createHash } from "node:crypto";

const SOURCE_PAGE = "/blog/ski-in-ski-out-hotels-2026-2027";
const SUBSCRIBER_TAG = "ski-2026-27";
const APPROVED_SIGNUPS = {
  "/blog/ski-in-ski-out-hotels-2026-2027": { pageTag: "ski-2026-27", interestTag: "", reachInterestTag: "kids-kit" },
  "/blog/bali-hotel-price-index-2026": { pageTag: "bali-hotel-price-index-2026", interestTag: "bali", reachInterestTag: "bali" },
  "/blog/bangkok-hotel-price-index-2026": { pageTag: "bangkok-hotel-price-index-2026", interestTag: "bangkok", reachInterestTag: "bangkok" },
  "/blog/bangkok-airport-hotels-2026": { pageTag: "bangkok-airport-hotels-2026", interestTag: "bangkok", reachInterestTag: "airport" },
  "/blog/tokyo-vs-bangkok-2026": { pageTag: "tokyo-vs-bangkok-2026", interestTag: "tokyo-bangkok", reachInterestTag: "tokyo-bangkok" },
  "/blog/seoul-food-price-index-2026": { pageTag: "seoul-food-price-index-2026", interestTag: "seoul", reachInterestTag: "seoul" },
  "/blog/ho-chi-minh-city-hotel-price-index-2026": { pageTag: "ho-chi-minh-city-hotel-price-index-2026", interestTag: "hcmc", reachInterestTag: "hcmc" },
  "/blog/bangkok-vs-ho-chi-minh-city-2026": { pageTag: "bangkok-vs-ho-chi-minh-city-2026", interestTag: "hcmc", reachInterestTag: "hcmc" },
} as const;
type SignupSourcePage = keyof typeof APPROVED_SIGNUPS;
type SignupConfig = (typeof APPROVED_SIGNUPS)[SignupSourcePage];

const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;
const REACH_API_BASE = "https://developers.hostinger.com/api/reach/v1";
const REACH_ALLOWED_PATHS = new Set(["/tags", "/contacts/fields", "/contacts"]);
const REACH_FIELD_DEFINITIONS = [
  "Signup source",
  "Consent timestamp",
  "Consent text version",
  "Interest",
] as const;
const REACH_REQUESTED_TAGS = ["ski-2026-27", "kids-kit", "bangkok", "bali", "tokyo-bangkok", "seoul", "hcmc", "airport"] as const;
const DEFAULT_GUIDE_CONSENT_TEXT = "I agree to receive these updates. See the Privacy Policy.";
const SKI_CONSENT_TEXT = "I agree to receive these ski-stay alerts. See the Privacy Policy.";

const attempts = new Map<string, { count: number; resetAt: number }>();

type JsonValue = Record<string, unknown> | Array<unknown>;

type ProviderPayload = {
  title?: unknown;
  detail?: unknown;
  message?: unknown;
  error?: unknown;
  errors?: Array<{ field?: unknown; message?: unknown }>;
};

type ReachTag = { uuid?: unknown; value?: unknown; name?: unknown };
type ReachField = { uuid?: unknown; label?: unknown };

class ProviderFailure extends Error {
  constructor(public readonly status: number, public readonly payload: ProviderPayload) {
    super("Provider request failed");
  }
}

class ProviderConfigurationFailure extends Error {
  constructor() {
    super("Provider configuration is incomplete");
  }
}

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

function consentTextFor(sourcePage: SignupSourcePage) {
  return sourcePage === SOURCE_PAGE ? SKI_CONSENT_TEXT : DEFAULT_GUIDE_CONSENT_TEXT;
}

function providerText(payload: ProviderPayload) {
  const title = typeof payload.title === "string" ? payload.title.toLowerCase() : "";
  const detail = typeof payload.detail === "string" ? payload.detail.toLowerCase() : "";
  const message = typeof payload.message === "string" ? payload.message.toLowerCase() : "";
  const error = typeof payload.error === "string" ? payload.error.toLowerCase() : "";
  const fields = (payload.errors ?? []).map(item => `${String(item.field ?? "")} ${String(item.message ?? "")}`.toLowerCase()).join(" ");
  return `${title} ${detail} ${message} ${error} ${fields}`;
}

function providerErrorMessage(payload: ProviderPayload) {
  const combined = providerText(payload);
  if (combined.includes("member exists") || combined.includes("already a member") || combined.includes("already subscribed") || combined.includes("already exists") || combined.includes("pending") || combined.includes("waiting for opt-in")) {
    return "You're already on the list. Check your inbox or spam for the confirmation.";
  }
  if (combined.includes("unsubscribed") || combined.includes("cleaned") || combined.includes("compliance") || combined.includes("forgotten email")) {
    return "We can't add this address automatically. Try another address or contact us.";
  }
  if (combined.includes("email") && (combined.includes("valid") || combined.includes("invalid") || combined.includes("format"))) {
    return "Please enter a valid email address.";
  }
  return "We could not start the email confirmation. Please try again shortly.";
}

function asCollection<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  for (const key of ["data", "items", "results"]) {
    if (Array.isArray(record[key])) return record[key] as T[];
  }
  if (typeof record.uuid === "string") return [payload as T];
  return [];
}

function reachConfig() {
  const token = process.env.REACH_API_TOKEN?.trim();
  const profileUuid = process.env.REACH_PROFILE_UUID?.trim();
  if (!token || !profileUuid) throw new ProviderConfigurationFailure();
  return { token, profileUuid };
}

async function readPayload(response: globalThis.Response): Promise<ProviderPayload | JsonValue> {
  return response.json().catch(() => ({})) as Promise<ProviderPayload | JsonValue>;
}

async function reachRequest(path: string, init: RequestInit = {}) {
  const { token, profileUuid } = reachConfig();
  if (!REACH_ALLOWED_PATHS.has(path)) throw new ProviderFailure(500, { error: "Reach endpoint is not allowed" });
  const response = await fetch(`${REACH_API_BASE}/profiles/${encodeURIComponent(profileUuid)}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers ?? {}),
    },
    signal: init.signal ?? AbortSignal.timeout(10_000),
  });
  const payload = await readPayload(response);
  if (!response.ok) throw new ProviderFailure(response.status, payload as ProviderPayload);
  return payload;
}

async function resolveReachTagUuids(signup: SignupConfig) {
  const names = Array.from(new Set(REACH_REQUESTED_TAGS));
  const payload = await reachRequest("/tags", {
    method: "POST",
    body: JSON.stringify({ names }),
  });
  const tags = asCollection<ReachTag>(payload);
  const tagNamesForContact = signup.pageTag === SUBSCRIBER_TAG
    ? [signup.pageTag, String(signup.reachInterestTag)]
    : [String(signup.reachInterestTag)];
  const tagUuids = tagNamesForContact.map(name => {
    const tag = tags.find(item => item.value === name || item.name === name);
    return typeof tag?.uuid === "string" ? tag.uuid : "";
  });
  if (tagUuids.some(uuid => !uuid)) throw new ProviderFailure(502, { error: "Reach did not return all requested tags" });
  return tagUuids;
}

async function resolveReachFields() {
  let fields = asCollection<ReachField>(await reachRequest("/contacts/fields"));
  for (const label of REACH_FIELD_DEFINITIONS) {
    let field = fields.find(item => item.label === label);
    if (!field) {
      const created = asCollection<ReachField>(await reachRequest("/contacts/fields", {
        method: "POST",
        body: JSON.stringify({ type: "text", label }),
      }));
      field = created.find(item => item.label === label);
      if (field) fields = [...fields, field];
    }
    if (!field || typeof field.uuid !== "string") throw new ProviderFailure(502, { error: "Reach did not return all requested fields" });
  }
  return Object.fromEntries(REACH_FIELD_DEFINITIONS.map(label => {
    const field = fields.find(item => item.label === label);
    return [label, field?.uuid];
  })) as Record<(typeof REACH_FIELD_DEFINITIONS)[number], string>;
}

async function submitToReach(email: string, sourcePage: SignupSourcePage, consentTimestamp: string) {
  const signup = APPROVED_SIGNUPS[sourcePage];
  const [tagUuids, fieldUuids] = await Promise.all([
    resolveReachTagUuids(signup),
    resolveReachFields(),
  ]);
  const fieldValues = [
    { uuid: fieldUuids["Signup source"], value: sourcePage },
    { uuid: fieldUuids["Consent timestamp"], value: consentTimestamp },
    { uuid: fieldUuids["Consent text version"], value: consentTextFor(sourcePage) },
    { uuid: fieldUuids.Interest, value: signup.reachInterestTag },
  ];
  await reachRequest("/contacts", {
    method: "POST",
    body: JSON.stringify({ email, tag_uuids: tagUuids, fields: fieldValues }),
  });
}

async function submitToMailchimp(email: string, sourcePage: SignupSourcePage, consentTimestamp: string) {
  const apiKey = process.env.MAILCHIMP_API_KEY;
  const serverPrefix = normalizeServerPrefix(process.env.MAILCHIMP_SERVER_PREFIX);
  const audienceId = process.env.MAILCHIMP_AUDIENCE_ID;
  if (!apiKey || !serverPrefix || !audienceId) throw new ProviderConfigurationFailure();

  const signup = APPROVED_SIGNUPS[sourcePage];
  const apiUrl = `https://${serverPrefix}.api.mailchimp.com/3.0/lists/${encodeURIComponent(audienceId)}/members/${subscriberHash(email)}`;
  const authHeaders = {
    Authorization: `Basic ${Buffer.from(`manus:${apiKey}`).toString("base64")}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  const tags = Array.from(new Set([signup.pageTag, signup.interestTag, `source:${sourcePage.slice(1)}`].filter(Boolean)));
  const response = await fetch(apiUrl, {
    method: "PUT",
    headers: authHeaders,
    body: JSON.stringify({ email_address: email, status_if_new: "pending", timestamp_signup: consentTimestamp }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ProviderFailure(response.status, await readPayload(response) as ProviderPayload);

  const tagResponse = await fetch(`${apiUrl}/tags`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify({ tags: tags.map(name => ({ name, status: "active" })) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tagResponse.ok) throw new ProviderFailure(tagResponse.status, await readPayload(tagResponse) as ProviderPayload);
}

export function registerMailchimpSubscribeRoute(app: Express) {
  app.post("/api/subscribe", async (req: Request, res: ExpressResponse) => {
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
    // receive a useful signal, while no contact is sent to either provider.
    if (body?.honeypot) {
      res.status(200).json({ ok: true });
      return;
    }

    if (!isValidEmail(body?.email) || body?.consent !== true || typeof body?.sourcePage !== "string" || !(body.sourcePage in APPROVED_SIGNUPS)) {
      res.status(400).json({ ok: false, message: "Please enter a valid email address and confirm consent." });
      return;
    }

    const email = body.email.trim().toLowerCase();
    const sourcePage = body.sourcePage as SignupSourcePage;
    const consentTimestamp = normalizeSignupTimestamp(body.consentTimestamp);
    const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase() === "reach" ? "reach" : "mailchimp";

    try {
      if (provider === "reach") {
        await submitToReach(email, sourcePage, consentTimestamp);
      } else {
        await submitToMailchimp(email, sourcePage, consentTimestamp);
      }
      res.status(200).json({ ok: true });
    } catch (error) {
      if (error instanceof ProviderConfigurationFailure) {
        res.status(503).json({ ok: false, message: "Signup is temporarily unavailable. Please try again shortly." });
        return;
      }
      if (error instanceof ProviderFailure) {
        res.status(502).json({ ok: false, message: providerErrorMessage(error.payload) });
        return;
      }
      res.status(502).json({ ok: false, message: "We could not reach the email service. Please try again shortly." });
    }
  });
}

export const mailchimpSubscribeConstants = {
  sourcePage: SOURCE_PAGE,
  subscriberTag: SUBSCRIBER_TAG,
  approvedSources: Object.keys(APPROVED_SIGNUPS),
  maxRequestsPerWindow: MAX_REQUESTS_PER_WINDOW,
  reachFieldDefinitions: REACH_FIELD_DEFINITIONS,
  reachRequestedTags: REACH_REQUESTED_TAGS,
  reachAllowedPaths: Array.from(REACH_ALLOWED_PATHS),
};
