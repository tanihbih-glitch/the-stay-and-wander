import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { searchMetadata as baliClientMetadata } from "../client/src/pages/BlogBaliHotelPriceIndex";
import { searchMetadata as bangkokClientMetadata } from "../client/src/pages/BlogBangkokHotelPriceIndex";
import { searchMetadata as tokyoBangkokClientMetadata } from "../client/src/pages/BlogTokyoBangkok";
import { pageMetadataConfig } from "../shared/seo";

describe("SSR and hydrated client metadata", () => {
  it("uses the same shared title and description for the three audited pages", () => {
    const metadataPairs = [
      [pageMetadataConfig.baliHotelPriceIndex, baliClientMetadata],
      [pageMetadataConfig.bangkokHotelPriceIndex, bangkokClientMetadata],
      [pageMetadataConfig.tokyoBangkokGuide, tokyoBangkokClientMetadata],
    ] as const;

    for (const [serverMetadata, clientMetadata] of metadataPairs) {
      expect(clientMetadata.title).toBe(serverMetadata.title);
      expect(clientMetadata.description).toBe(serverMetadata.description);
      expect(clientMetadata.url).toBe(serverMetadata.url);
    }
  });

  it("keeps hydration responsible for document.title and the description tag", () => {
    const headSource = readFileSync("client/src/components/Head.tsx", "utf8");

    expect(headSource).toContain("document.title = title");
    expect(headSource).toContain('updateMetaTag("description", description)');
  });
});
