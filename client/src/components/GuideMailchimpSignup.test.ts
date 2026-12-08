import { describe, expect, it } from "vitest";
import { validateEmail } from "./GuideMailchimpSignup";

describe("validateEmail", () => {
  it("accepts a normal email address and trims surrounding whitespace", () => {
    expect(validateEmail("  tanihplace01@example.com ")).toBe("");
  });

  it("rejects an empty value", () => {
    expect(validateEmail(" ")).toBe("Enter your email address.");
  });

  it("rejects malformed addresses with a clear message", () => {
    expect(validateEmail("not-an-email")).toBe("Enter a valid email address, such as you@example.com.");
    expect(validateEmail("name@example")).toBe("Enter a valid email address, such as you@example.com.");
  });
});
