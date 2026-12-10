import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const fetchMock = vi.fn();

async function synthesizeWith(provider: string | undefined) {
  vi.stubEnv("TTS_PROVIDER", provider);
  vi.resetModules();
  const { synthesizeChunk } = await import("@/lib/tts");
  await synthesizeChunk("Call me Ishmael.", "voice-123");
  const [url, init] = fetchMock.mock.calls[0];
  return { url: String(url), body: JSON.parse(init.body) };
}

describe("synthesizeChunk provider selection", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(new Response("audio"));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("MOCK_TTS", "false");
    vi.stubEnv("ELEVENLABS_API_KEY", "test-key");
    vi.stubEnv("OPENAI_API_KEY", "test-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([undefined, ""])(
    "should_use_elevenlabs_when_provider_is_%s",
    async (provider) => {
      const { url, body } = await synthesizeWith(provider);

      expect(url).toBe("https://api.elevenlabs.io/v1/text-to-speech/voice-123");
      expect(body.model_id).toBe("eleven_multilingual_v2");
    }
  );

  it("should_reject_an_unknown_provider_without_calling_anyone", async () => {
    await expect(synthesizeWith("unknown")).rejects.toThrow("No narration model");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("should_use_openai_only_when_explicitly_selected", async () => {
    const { url } = await synthesizeWith("openai");

    expect(url).toBe("https://api.openai.com/v1/audio/speech");
  });
});
