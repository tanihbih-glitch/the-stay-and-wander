import { useState, type FormEvent } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { trackAnalyticsEvent } from "@/lib/analytics";

type SignupState = "idle" | "submitting" | "success" | "error";

type GuideMailchimpSignupProps = {
  sourcePage: string;
  interestTag: "bangkok" | "bali" | "tokyo-bangkok" | "seoul" | "hcmc";
  heading: string;
  compact?: boolean;
};

export function validateEmail(value: string) {
  const email = value.trim();
  if (!email) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "Enter a valid email address, such as you@example.com.";
  return "";
}

export default function GuideMailchimpSignup({ sourcePage, interestTag, heading, compact = false }: GuideMailchimpSignupProps) {
  const [state, setState] = useState<SignupState>("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const responseTarget = `mailchimp-response-${sourcePage.replace(/[^a-z0-9]+/gi, "-")}-${compact ? "compact" : "full"}`;
  const pageTag = sourcePage.replace(/^\//, "").replace(/\//g, "-");
  const emailError = emailTouched ? validateEmail(email) : "";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const emailValue = String(formData.get("EMAIL") || "").trim();
    const validationMessage = validateEmail(emailValue);
    setEmailTouched(true);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      setState("error");
      return;
    }
    setState("submitting");
    setErrorMessage("");
    try {
      const response = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          email: emailValue,
          consent: formData.get("CONSENT") === "on",
          consentTimestamp: new Date().toISOString(),
          sourcePage,
          honeypot: String(formData.get("company") || ""),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!response.ok || !result.ok) throw new Error(result.message || "We could not start the email confirmation. Please try again shortly.");
      setState("success");
      form.reset();
      setEmail("");
      setEmailTouched(false);
      trackAnalyticsEvent("email_signup", { signup_name: pageTag, interest_tag: interestTag });
    } catch (error) {
      setState("error");
      setErrorMessage(error instanceof Error ? error.message : "We could not start the email confirmation. Please try again shortly.");
    }
  };

  return (
    <section className={compact ? "rounded-2xl border border-[#cfe4ee] bg-white/95 p-5 shadow-sm" : "rounded-3xl border border-[#cfe4ee] bg-[#f5fbfd] p-6 shadow-sm md:p-8"} aria-labelledby={`${pageTag}-signup-${compact ? "compact" : "full"}`}>
      <div className="flex items-start gap-3"><span className="mt-1 rounded-full bg-[#edf7fb] p-2 text-[#0077B6]" aria-hidden="true"><Mail className="h-5 w-5" /></span><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0077B6]">Travel updates</p><h2 id={`${pageTag}-signup-${compact ? "compact" : "full"}`} className={compact ? "mt-1 font-playfair text-xl font-bold text-[#0D1B2A]" : "mt-1 font-playfair text-2xl font-bold text-[#0D1B2A]"}>{heading}</h2></div></div>
      <p className="mt-3 text-sm leading-relaxed text-slate-700">Get practical updates and fresh planning notes for this guide—about 1–2 emails per month; unsubscribe any time.</p>
      {state === "success" && <p className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800" role="status">Check your inbox to confirm.</p>}
      {state === "error" && <p className="mt-5 rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-800" role="alert">{errorMessage}</p>}
      <form method="post" target={responseTarget} onSubmit={handleSubmit} className="mt-5 space-y-4" data-email-signup-form={pageTag}>
        <label className="block text-sm font-semibold text-[#0D1B2A]" htmlFor={`${pageTag}-email-${compact ? "compact" : "full"}`}>Email address<input id={`${pageTag}-email-${compact ? "compact" : "full"}`} name="EMAIL" type="email" value={email} onChange={(event) => { const nextEmail = event.target.value; const nextError = emailTouched ? validateEmail(nextEmail) : ""; setEmail(nextEmail); setErrorMessage(nextError); setState(nextError ? "error" : "idle"); }} onBlur={() => setEmailTouched(true)} autoComplete="email" required aria-invalid={Boolean(emailError)} aria-describedby={emailError ? `${pageTag}-email-error-${compact ? "compact" : "full"}` : undefined} disabled={state === "submitting"} className={`mt-2 w-full rounded-xl border bg-white px-3 py-3 font-normal outline-none focus:ring-2 disabled:opacity-60 ${emailError ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20" : "border-slate-300 focus:border-[#0077B6] focus:ring-2 focus:ring-[#0077B6]/20"}`} /></label>
        {emailError && <p id={`${pageTag}-email-error-${compact ? "compact" : "full"}`} className="-mt-2 text-sm font-medium text-rose-700" role="alert">{emailError}</p>}
        <label className="flex items-start gap-3 text-sm leading-relaxed text-slate-700"><input name="CONSENT" type="checkbox" required disabled={state === "submitting"} className="mt-1 h-4 w-4 shrink-0 accent-[#0077B6]" /><span>I agree to receive these updates. See the <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0077B6] underline">Privacy Policy</a>.</span></label>
        <input type="hidden" name="SOURCE_PAGE" value={sourcePage} />
        <div aria-hidden="true" className="absolute left-[-5000px] h-px w-px overflow-hidden"><input type="text" name="company" tabIndex={-1} autoComplete="off" /></div>
        <button type="submit" disabled={state === "submitting"} className="inline-flex items-center justify-center rounded-full bg-[#F4A261] px-5 py-3 text-sm font-bold text-[#0D1B2A] transition hover:-translate-y-0.5 hover:bg-[#f7b47c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0077B6] disabled:cursor-wait disabled:opacity-60">{state === "submitting" ? "Sending…" : state === "success" ? "Sign up another email" : "Get the updates"}</button>
      </form>
      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-slate-500"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0077B6]" aria-hidden="true" /> Your email, consent timestamp, source page, and selected interest are handled by our configured provider—Hostinger Reach for the migration, with Mailchimp as the fallback—for double opt-in; this site does not store them in its own database.</p>
      <iframe title="Mailchimp signup response" name={responseTarget} className="hidden" />
    </section>
  );
}
