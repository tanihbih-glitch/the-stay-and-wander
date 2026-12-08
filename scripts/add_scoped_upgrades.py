from pathlib import Path

root=Path('/home/ubuntu/the-stay-and-wander/client/src')

def add_import(path, line):
    p=root/'pages'/path; s=p.read_text();
    if line not in s:
        s=s.replace('\n', '\n'+line+'\n', 1)
    p.write_text(s)

def replace_once(path, old, new):
    p=root/'pages'/path; s=p.read_text();
    if old not in s:
        raise SystemExit(f'missing marker {path}: {old[:80]}')
    p.write_text(s.replace(old,new,1))

# Bali
add_import('BlogBaliHotelPriceIndex.tsx','import CheckLiveRates from "@/components/CheckLiveRates";\nimport GuideMailchimpSignup from "@/components/GuideMailchimpSignup";')
replace_once('BlogBaliHotelPriceIndex.tsx',
'''        </section>\n\n        <section className="mt-14" aria-labelledby="summary-title">''',
'''        </section>\n\n        <CheckLiveRates href={BALI_HOTEL_PRICE_INDEX_AFFILIATE_LINKS.hotels} partner="stay22" pageSlug="bali-hotel-price-index-2026" ctaLocation="intro" title="Check live Bali hotel rates" mobileBar />\n\n        <section className="mt-14" aria-labelledby="summary-title">''')
replace_once('BlogBaliHotelPriceIndex.tsx','''        <section className="mt-16 rounded-3xl bg-[#0D1B2A]''','''        <div className="mt-12"><GuideMailchimpSignup sourcePage="/blog/bali-hotel-price-index-2026" interestTag="bali" heading="Get Bali hotel price updates" /></div>\n\n        <section className="mt-16 rounded-3xl bg-[#0D1B2A]''')

# Bangkok index
add_import('BlogBangkokHotelPriceIndex.tsx','import CheckLiveRates from "@/components/CheckLiveRates";\nimport GuideMailchimpSignup from "@/components/GuideMailchimpSignup";')
replace_once('BlogBangkokHotelPriceIndex.tsx','''        <section id="bangkok-benchmark"''','''        <CheckLiveRates href={TRIP_COM_HOTEL_WIDGET_URL} partner="tripcom" pageSlug="bangkok-hotel-price-index-2026" ctaLocation="intro" title="Check live Bangkok hotel rates" mobileBar />\n        <section id="bangkok-benchmark"''')
replace_once('BlogBangkokHotelPriceIndex.tsx','''        <section id="bangkok-live-rates"''','''        <div className="mt-12"><GuideMailchimpSignup sourcePage="/blog/bangkok-hotel-price-index-2026" interestTag="bangkok" heading="Get Bangkok hotel price updates" /></div>\n        <section id="bangkok-live-rates"''')

# Bangkok airport
add_import('BlogBangkokAirportHotels.tsx','import CheckLiveRates from "@/components/CheckLiveRates";\nimport GuideMailchimpSignup from "@/components/GuideMailchimpSignup";')
replace_once('BlogBangkokAirportHotels.tsx','''          <section id="layover-decision"''','''          <CheckLiveRates href={TRIP_COM_HOTEL_WIDGET_URL} partner="tripcom" pageSlug="bangkok-airport-hotels-2026" ctaLocation="intro" title="Check live airport-area rates" mobileBar />\n          <section id="layover-decision"''')
replace_once('BlogBangkokAirportHotels.tsx','''          <section id="airport-faq"''','''          <div className="mt-12"><GuideMailchimpSignup sourcePage="/blog/bangkok-airport-hotels-2026" interestTag="bangkok" heading="Get Bangkok airport stay updates" /></div>\n          <section id="airport-faq"''')

# Tokyo / Bangkok
add_import('BlogTokyoBangkok.tsx','import CheckLiveRates from "@/components/CheckLiveRates";\nimport GuideMailchimpSignup from "@/components/GuideMailchimpSignup";')
replace_once('BlogTokyoBangkok.tsx','''          {/* Comparison Table */}''','''          <div className="mb-12"><CheckLiveRates href="https://booking.stay22.com/thestayandwander/r-lvU3PLVF" partner="stay22" pageSlug="tokyo-vs-bangkok-2026" ctaLocation="intro" title="Check live hotel rates for Tokyo and Bangkok" mobileBar /></div>\n          {/* Comparison Table */}''')
replace_once('BlogTokyoBangkok.tsx','''          {/* Final CTA Section */}''','''          <div className="mb-12"><GuideMailchimpSignup sourcePage="/blog/tokyo-vs-bangkok-2026" interestTag="tokyo-bangkok" heading="Get Tokyo–Bangkok comparison updates" /></div>\n          {/* Final CTA Section */}''')

# Seoul
add_import('BlogSeoulFoodPriceIndex.tsx','import CheckLiveRates from "@/components/CheckLiveRates";\nimport GuideMailchimpSignup from "@/components/GuideMailchimpSignup";')
replace_once('BlogSeoulFoodPriceIndex.tsx','''        </section>\n\n        <section className="mt-14" aria-labelledby="markets-title">''','''        </section>\n\n        <CheckLiveRates href={SEOUL_DINING_AFFILIATE_LINKS.stay22} partner="stay22" pageSlug="seoul-food-price-index-2026" ctaLocation="intro" title="Check live Seoul hotel rates" mobileBar />\n\n        <section className="mt-14" aria-labelledby="markets-title">''')
replace_once('BlogSeoulFoodPriceIndex.tsx','''        <section className="mt-14 rounded-3xl bg-[#0D1B2A]''','''        <div className="mt-12"><GuideMailchimpSignup sourcePage="/blog/seoul-food-price-index-2026" interestTag="seoul" heading="Get Seoul food and stay updates" /></div>\n\n        <section className="mt-14 rounded-3xl bg-[#0D1B2A]''')

# HCMC
add_import('BlogHoChiMinhCityHotelPriceIndex.tsx','import CheckLiveRates from "@/components/CheckLiveRates";\nimport GuideMailchimpSignup from "@/components/GuideMailchimpSignup";')
replace_once('BlogHoChiMinhCityHotelPriceIndex.tsx','''          <section id="hcmc-benchmark"''','''          <CheckLiveRates href="https://booking.stay22.com/thestayandwander/bEUkQtNQBH" partner="stay22" pageSlug="ho-chi-minh-city-hotel-price-index-2026" ctaLocation="intro" title="Check live Ho Chi Minh City hotel rates" mobileBar />\n          <section id="hcmc-benchmark"''')
replace_once('BlogHoChiMinhCityHotelPriceIndex.tsx','''          <HcmcLiveHotelSearch />''','''          <div className="mt-12"><GuideMailchimpSignup sourcePage="/blog/ho-chi-minh-city-hotel-price-index-2026" interestTag="hcmc" heading="Get Ho Chi Minh City hotel price updates" /></div>\n          <HcmcLiveHotelSearch />''')

# Bangkok vs HCMC passes an optional CTA config to shared comparison architecture
p=root/'pages'/'BlogBangkokVsHoChiMinh.tsx'; s=p.read_text();
s=s.replace('  updated: articleMetadata.lastUpdated,\n};','''  updated: articleMetadata.lastUpdated,\n  bookingCta: { href: "https://booking.stay22.com/thestayandwander/bEUkQtNQBH", partner: "stay22", pageSlug: "bangkok-vs-ho-chi-minh-city-2026", interestTag: "hcmc", title: "Check live Bangkok and HCMC hotel rates" },\n};''')
p.write_text(s)
