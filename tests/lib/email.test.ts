import { describe, it, expect, vi, beforeEach } from "vitest";

const sendMock = vi.fn();
vi.mock("resend", () => ({
  Resend: vi.fn(function (this: { emails: unknown }) {
    this.emails = { send: sendMock };
  }),
}));

import { MockEmailSender, ResendEmailSender, createEmailSender } from "../../src/lib/email";

const MESSAGE = {
  to: "owner@example.test", from: "GutenBites <sender@example.test>",
  subject: "Hello", text: "plain", html: "<p>plain</p>",
};

describe("MockEmailSender", () => {
  it("records what it was asked to send", async () => {
    const sender = new MockEmailSender();
    await sender.send(MESSAGE);
    expect(sender.sent).toEqual([MESSAGE]);
  });

  it("can be told to fail", async () => {
    const sender = new MockEmailSender();
    sender.failNext = 1;
    await expect(sender.send(MESSAGE)).rejects.toThrow(/mock email failure/);
    expect(sender.sent).toHaveLength(0);
  });
});

describe("ResendEmailSender", () => {
  beforeEach(() => sendMock.mockReset());

  it("passes the message to Resend and returns the email id", async () => {
    sendMock.mockResolvedValue({ data: { id: "email-1" }, error: null });
    const result = await new ResendEmailSender("test-key").send(MESSAGE);
    expect(sendMock).toHaveBeenCalledWith(MESSAGE);
    expect(result.id).toBe("email-1");
  });

  it("throws when Resend reports an error", async () => {
    sendMock.mockResolvedValue({ data: null, error: { name: "validation_error", message: "bad sender" } });
    await expect(new ResendEmailSender("test-key").send(MESSAGE)).rejects.toThrow(/bad sender/);
  });
});

describe("createEmailSender", () => {
  it("returns the mock when MOCK_EMAIL is true", () => {
    expect(createEmailSender({ MOCK_EMAIL: "true" })).toBeInstanceOf(MockEmailSender);
  });

  it("returns the Resend sender when a key is set", () => {
    expect(createEmailSender({ RESEND_API_KEY: "test-key" })).toBeInstanceOf(ResendEmailSender);
  });

  it("refuses to run without a key", () => {
    expect(() => createEmailSender({})).toThrow(/RESEND_API_KEY/);
  });
});
