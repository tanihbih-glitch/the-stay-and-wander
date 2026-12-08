import { ArrowRight, X } from "lucide-react";
import { useEffect, useState } from "react";

type CheckLiveRatesProps = {
  href: string;
  partner: "stay22" | "tripcom" | "aviasales";
  pageSlug: string;
  ctaLocation: string;
  title?: string;
  description?: string;
  label?: string;
  mobileBar?: boolean;
};

const partnerLabel: Record<CheckLiveRatesProps["partner"], string> = {
  stay22: "Stay22",
  tripcom: "Trip.com",
  aviasales: "Aviasales",
};

export default function CheckLiveRates({
  href,
  partner,
  pageSlug,
  ctaLocation,
  title = "Check live rates",
  description = "Compare current availability, taxes, and final booking terms for your dates.",
  label = `Check live rates on ${partnerLabel[partner]}`,
  mobileBar = false,
}: CheckLiveRatesProps) {
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDismissed(window.sessionStorage.getItem(`dismissed-booking-bar:${pageSlug}`) === "1");
  }, [pageSlug]);

  const dismiss = () => {
    setDismissed(true);
    window.sessionStorage.setItem(`dismissed-booking-bar:${pageSlug}`, "1");
  };

  const link = (
    <a
      href={href}
      target="_blank"
      rel="sponsored nofollow"
      data-cta-type="check_availability_click"
      data-cta-location={ctaLocation}
      data-affiliate-partner={partner}
      data-affiliate-category={partner === "aviasales" ? "flight" : "hotel"}
      className="inline-flex items-center gap-2 rounded-full bg-[#F4A261] px-5 py-3 text-sm font-bold text-[#0D1B2A] transition hover:-translate-y-0.5 hover:bg-[#f7b879] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0077B6] focus-visible:ring-offset-2"
    >
      {label}<ArrowRight className="h-4 w-4" aria-hidden="true" />
    </a>
  );

  return (
    <>
      <section className="mt-8 rounded-2xl border border-[#cfe4ee] bg-[#f5fbfd] p-5" aria-label={title}>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#0077B6]">Live availability</p>
        <h3 className="mt-2 font-playfair text-2xl font-bold text-[#0D1B2A]">{title}</h3>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700">{description}</p>
        <div className="mt-4">{link}</div>
      </section>
      {mobileBar && !dismissed && (
        <div className="fixed inset-x-3 bottom-3 z-40 md:hidden" role="region" aria-label="Mobile booking shortcut">
          <div className="flex items-center gap-2 rounded-2xl border border-[#cfe4ee] bg-[#0D1B2A] p-2 shadow-[0_12px_35px_rgba(13,27,42,0.28)]">
            <div className="min-w-0 flex-1 px-2"><p className="truncate text-xs font-semibold text-white">Check live rates</p><p className="truncate text-[11px] text-slate-300">{partnerLabel[partner]}</p></div>
            <a href={href} target="_blank" rel="sponsored nofollow" data-cta-type="check_availability_click" data-cta-location={`${ctaLocation}_mobile_bar`} data-affiliate-partner={partner} data-affiliate-category={partner === "aviasales" ? "flight" : "hotel"} className="rounded-full bg-[#F4A261] px-3 py-2 text-xs font-bold text-[#0D1B2A]">Check rates</a>
            <button type="button" onClick={dismiss} aria-label="Dismiss mobile booking shortcut" className="rounded-full p-2 text-slate-300 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
          </div>
        </div>
      )}
    </>
  );
}
