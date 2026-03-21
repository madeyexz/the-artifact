import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/app/auth/verify/verify-page-client", () => ({
  default: ({ token, email }: { token: string | null; email: string | null }) => (
    <div data-testid="verify-page-client">
      {token ?? ""}|{email ?? ""}
    </div>
  ),
}));

import VerifyPage from "@/app/auth/verify/page";

describe("VerifyPage server wrapper", () => {
  it("passes resolved search params to the client component", async () => {
    const view = await VerifyPage({
      searchParams: Promise.resolve({
        token: ["token_123", "ignored"],
        email: "test@example.com",
      }),
    });

    render(view);

    expect(screen.getByTestId("verify-page-client").textContent).toBe(
      "token_123|test@example.com",
    );
  });
});
