import { afterEach, describe, expect, it, vi } from "vitest";

const sendMock = vi.fn();
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

const { sendEmail } = await import("@/lib/mailer");

afterEach(() => {
  sendMock.mockReset();
  delete process.env.RESEND_API_KEY;
});

describe("sendEmail", () => {
  it("simulates the send when no API key is configured", async () => {
    const result = await sendEmail({ to: "a@b.io", subject: "Hi", text: "Hello" });
    expect(result).toEqual({ ok: true, providerId: null, simulated: true });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("returns the provider id on a real send", async () => {
    process.env.RESEND_API_KEY = "re_test";
    sendMock.mockResolvedValue({ data: { id: "prov_1" }, error: null });

    const result = await sendEmail({ to: "a@b.io", subject: "Hi", text: "Hello" });
    expect(result).toEqual({ ok: true, providerId: "prov_1", simulated: false });
  });

  it("surfaces a provider error", async () => {
    process.env.RESEND_API_KEY = "re_test";
    sendMock.mockResolvedValue({ data: null, error: { message: "domain not verified" } });

    const result = await sendEmail({ to: "a@b.io", subject: "Hi", text: "Hello" });
    expect(result).toEqual({ ok: false, error: "domain not verified" });
  });

  it("catches a thrown transport error", async () => {
    process.env.RESEND_API_KEY = "re_test";
    sendMock.mockRejectedValue(new Error("network down"));

    const result = await sendEmail({ to: "a@b.io", subject: "Hi", text: "Hello" });
    expect(result).toEqual({ ok: false, error: "network down" });
  });
});
