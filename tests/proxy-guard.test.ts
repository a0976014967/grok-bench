import { describe, expect, it } from "vitest";
import { readApiKey, validateChatBody } from "../src/lib/proxy-guard";

describe("proxy guard", () => {
  it("accepts a well-formed chat request", () => {
    const result = validateChatBody({
      model: "grok-4.7",
      temperature: 0.2,
      max_tokens: 400,
      messages: [{ role: "user", content: "Hello" }],
    });
    expect(result.ok).toBe(true);
  });

  it("rejects unknown models and oversized token limits", () => {
    expect(validateChatBody({ model: "not-a-model", messages: [{ role: "user", content: "Hi" }] }).ok).toBe(false);
    expect(
      validateChatBody({
        model: "grok-3",
        max_tokens: 9000,
        messages: [{ role: "user", content: "Hi" }],
      }).ok,
    ).toBe(false);
  });

  it("prefers a visitor key and never requires a specific prefix", () => {
    expect(readApiKey("xai-test-key-123", "server-key")).toBe("xai-test-key-123");
    expect(readApiKey(null, "server-key-value")).toBe("server-key-value");
    expect(readApiKey("short", undefined)).toBeNull();
  });
});
