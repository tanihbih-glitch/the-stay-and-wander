import { afterEach, describe, expect, it, vi } from "vitest";
import { registerMailchimpSubscribeRoute } from "./mailchimpSubscribe";

function captureHandler() {
  let handler: ((req: any, res: any) => Promise<void>) | undefined;
  const app = {
    post: (_path: string, callback: (req: any, res: any) => Promise<void>) => { handler = callback; },
  } as any;
  registerMailchimpSubscribeRoute(app);
  return handler;
}

function responseRecorder() {
  let statusCode = 200;
  let payload: unknown;
  const response = {
    setHeader: () => undefined,
    status(code: number) { statusCode = code; return response; },
    json(value: unknown) { payload = value; return response; },
  };
  return { response, get statusCode() { return statusCode; }, get payload() { return payload; } };
}

describe("Mailchimp subscribe endpoint", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.EMAIL_PROVIDER;
    delete process.env.REACH_API_TOKEN;
    delete process.env.REACH_PROFILE_UUID;
  });

  it("creates a pending tagged contact without exposing email data to the client response", async () => {
    process.env.MAILCHIMP_API_KEY = "test-key";
    process.env.MAILCHIMP_SERVER_PREFIX = "https://us10.admin.mailchimp.com/";
    process.env.MAILCHIMP_AUDIENCE_ID = "audience-id";
    const requests: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      requests.push(init);
      return new Response(JSON.stringify({ status: "pending" }), { status: 200 });
    }));

    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({
      ip: "203.0.113.22",
      socket: { remoteAddress: "203.0.113.22" },
      body: {
        email: "test@example.com",
        consent: true,
        consentTimestamp: "2026-10-28T12:00:00.000Z",
        sourcePage: "/blog/ski-in-ski-out-hotels-2026-2027",
        honeypot: "",
      },
    }, recorded.response);

    expect(recorded.statusCode).toBe(200);
    expect(recorded.payload).toEqual({ ok: true });
    expect(requests).toHaveLength(2);
    expect(requests[0].method).toBe("PUT");
    const body = JSON.parse(String(requests[0].body));
    expect(body.status_if_new).toBe("pending");
    expect(body.timestamp_signup).toBe("2026-10-28T12:00:00Z");
    expect(body.tags).toBeUndefined();
    expect(requests[1].method).toBe("POST");
    expect(JSON.parse(String(requests[1].body)).tags).toEqual([
      { name: "ski-2026-27", status: "active" },
      { name: "source:blog/ski-in-ski-out-hotels-2026-2027", status: "active" },
    ]);
  });

  it("maps an approved hotel guide to its page and interest tags server-side", async () => {
    process.env.MAILCHIMP_API_KEY = "test-key";
    process.env.MAILCHIMP_SERVER_PREFIX = "us10";
    process.env.MAILCHIMP_AUDIENCE_ID = "audience-id";
    const requests: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      requests.push(init);
      return new Response(JSON.stringify({ status: "pending" }), { status: 200 });
    }));
    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({ ip: "203.0.113.90", socket: { remoteAddress: "203.0.113.90" }, body: {
      email: "bali@example.com", consent: true, consentTimestamp: "2026-12-05T18:50:34Z", sourcePage: "/blog/bali-hotel-price-index-2026", honeypot: "",
    } }, recorded.response);
    expect(recorded.statusCode).toBe(200);
    expect(JSON.parse(String(requests[1]?.body)).tags).toEqual([
      { name: "bali-hotel-price-index-2026", status: "active" },
      { name: "bali", status: "active" },
      { name: "source:blog/bali-hotel-price-index-2026", status: "active" },
    ]);
  });

  it("rejects an unknown source page before calling Mailchimp", async () => {
    process.env.MAILCHIMP_API_KEY = "test-key";
    process.env.MAILCHIMP_SERVER_PREFIX = "us10";
    process.env.MAILCHIMP_AUDIENCE_ID = "audience-id";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({ ip: "203.0.113.91", socket: { remoteAddress: "203.0.113.91" }, body: {
      email: "unknown@example.com", consent: true, sourcePage: "/blog/not-approved", honeypot: "",
    } }, recorded.response);
    expect(recorded.statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("silently ignores a filled honeypot without calling Mailchimp", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({
      ip: "203.0.113.23",
      socket: { remoteAddress: "203.0.113.23" },
      body: { email: "bot@example.com", consent: true, sourcePage: "/blog/ski-in-ski-out-hotels-2026-2027", honeypot: "filled" },
    }, recorded.response);

    expect(recorded.statusCode).toBe(200);
    expect(recorded.payload).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("normalizes browser millisecond timestamps before sending a pending signup", async () => {
    process.env.MAILCHIMP_API_KEY = "test-key";
    process.env.MAILCHIMP_SERVER_PREFIX = "us10";
    process.env.MAILCHIMP_AUDIENCE_ID = "audience-id";
    const requests: RequestInit[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      requests.push(init);
      return new Response(JSON.stringify({ status: "pending" }), { status: 200 });
    }));
    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({ ip: "203.0.113.24", socket: { remoteAddress: "203.0.113.24" }, body: {
      email: "ski3@example.com", consent: true, consentTimestamp: "2026-12-05T18:50:34.154Z", sourcePage: "/blog/ski-in-ski-out-hotels-2026-2027", honeypot: "",
    } }, recorded.response);
    expect(recorded.statusCode).toBe(200);
    expect(JSON.parse(String(requests[0]?.body)).timestamp_signup).toBe("2026-12-05T18:50:34Z");
  });

  it.each([
    ["Member Exists", "The email address is already subscribed.", "You're already on the list. Check your inbox or spam for the confirmation."],
    ["Forgotten Email Not Subscribed", "This email address is unsubscribed.", "We can't add this address automatically. Try another address or contact us."],
    ["Invalid Resource", "The resource submitted could not be validated.", "We could not start the email confirmation. Please try again shortly."],
  ])("maps Mailchimp error %s without leaking provider details", async (title, detail, message) => {
    process.env.MAILCHIMP_API_KEY = "test-key";
    process.env.MAILCHIMP_SERVER_PREFIX = "us10";
    process.env.MAILCHIMP_AUDIENCE_ID = "audience-id";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ title, detail }), { status: 400 })));
    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({ ip: `203.0.113.${30 + Math.floor(Math.random() * 20)}`, socket: { remoteAddress: "test" }, body: {
      email: "mapping@example.com", consent: true, consentTimestamp: "2026-12-05T18:50:34Z", sourcePage: "/blog/ski-in-ski-out-hotels-2026-2027", honeypot: "",
    } }, recorded.response);
    expect(recorded.statusCode).toBe(502);
    expect(recorded.payload).toEqual({ ok: false, message });
  });

  it("uses Reach when explicitly selected and sends a pending contact with requested tags and fields", async () => {
    process.env.EMAIL_PROVIDER = "reach";
    process.env.REACH_API_TOKEN = "reach-test-token";
    process.env.REACH_PROFILE_UUID = "profile-uuid";
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const tags = ["ski-2026-27", "kids-kit", "bangkok", "bali", "tokyo-bangkok", "seoul", "hcmc", "airport"].map((value, index) => ({ uuid: `tag-${index}`, value }));
    const fields = ["Signup source", "Consent timestamp", "Consent text version", "Interest"].map((label, index) => ({ uuid: `field-${index}`, label }));
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
      requests.push({ url, init });
      if (url.endsWith("/tags")) return new Response(JSON.stringify(tags), { status: 200 });
      if (url.endsWith("/contacts/fields") && init.method === "POST") {
        const body = JSON.parse(String(init.body));
        return new Response(JSON.stringify([fields.find(field => field.label === body.label)]), { status: 201 });
      }
      if (url.endsWith("/contacts/fields")) return new Response(JSON.stringify([]), { status: 200 });
      if (url.endsWith("/contacts")) return new Response(JSON.stringify({ uuid: "contact-uuid", subscription_status: "pending" }), { status: 201 });
      return new Response(JSON.stringify({}), { status: 200 });
    }));

    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({ ip: "203.0.113.120", socket: { remoteAddress: "203.0.113.120" }, body: {
      email: "reach@example.com", consent: true, consentTimestamp: "2026-12-11T08:00:00.000Z", sourcePage: "/blog/bali-hotel-price-index-2026", honeypot: "",
    } }, recorded.response);

    expect(recorded.statusCode).toBe(200);
    expect(recorded.payload).toEqual({ ok: true });
    expect(requests.every(({ url }) => {
      const parsed = new URL(url);
      return parsed.origin === "https://developers.hostinger.com" && /^\/api\/reach\/v1\/profiles\/profile-uuid\/(tags|contacts|contacts\/fields)$/.test(parsed.pathname);
    })).toBe(true);
    expect(requests.some(request => request.url.includes("developers.hostinger.com/api/reach/v1/profiles/profile-uuid/tags"))).toBe(true);
    const contactRequest = requests.find(request => request.url.endsWith("/profiles/profile-uuid/contacts") && request.init.method === "POST");
    expect(contactRequest).toBeDefined();
    expect(contactRequest?.init.headers).toMatchObject({ Authorization: "Bearer reach-test-token" });
    const contactBody = JSON.parse(String(contactRequest?.init.body));
    expect(contactBody.email).toBe("reach@example.com");
    expect(contactBody.tag_uuids).toEqual(["tag-3"]);
    expect(contactBody.fields).toEqual([
      { uuid: "field-0", value: "/blog/bali-hotel-price-index-2026" },
      { uuid: "field-1", value: "2026-12-11T08:00:00Z" },
      { uuid: "field-2", value: "I agree to receive these updates. See the Privacy Policy." },
      { uuid: "field-3", value: "bali" },
    ]);
    expect(JSON.stringify(recorded.payload)).not.toContain("reach@example.com");
  });

  it("does not call Reach when its selected provider is missing credentials", async () => {
    process.env.EMAIL_PROVIDER = "reach";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const handler = captureHandler();
    const recorded = responseRecorder();
    await handler?.({ ip: "203.0.113.121", socket: { remoteAddress: "203.0.113.121" }, body: {
      email: "missing-config@example.com", consent: true, sourcePage: "/blog/ski-in-ski-out-hotels-2026-2027", honeypot: "",
    } }, recorded.response);
    expect(recorded.statusCode).toBe(503);
    expect(recorded.payload).toEqual({ ok: false, message: "Signup is temporarily unavailable. Please try again shortly." });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
