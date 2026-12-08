import { Resend } from "resend";
import type { EmailMessage, EmailSender } from "../pipeline/episode/types";

export type { EmailMessage, EmailSender };

/** Sends through Resend. The key comes from the environment, never from code. */
export class ResendEmailSender implements EmailSender {
  private readonly client: Resend;

  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }

  async send(message: EmailMessage): Promise<{ id: string | null }> {
    const { data, error } = await this.client.emails.send(message);
    if (error) {
      throw new Error(`Email send failed (${error.name}): ${error.message}`);
    }
    return { id: data?.id ?? null };
  }
}

/** Records messages instead of sending them; used by tests and mock runs. */
export class MockEmailSender implements EmailSender {
  sent: EmailMessage[] = [];
  failNext = 0;

  async send(message: EmailMessage): Promise<{ id: string | null }> {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error("mock email failure");
    }
    this.sent.push(message);
    return { id: `mock-${this.sent.length}` };
  }
}

export function createEmailSender(
  env: Record<string, string | undefined> = process.env
): EmailSender {
  if (env.MOCK_EMAIL === "true") return new MockEmailSender();
  if (!env.RESEND_API_KEY) {
    throw new Error("Missing required environment variable: RESEND_API_KEY (or set MOCK_EMAIL=true)");
  }
  return new ResendEmailSender(env.RESEND_API_KEY);
}
