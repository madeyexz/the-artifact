import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockVerifyMagicLink = vi.fn();
const mockRegenerateApiKey = vi.fn();
const mockUseQuery = vi.fn();

vi.mock("convex/react", () => ({
  useMutation: (mutationRef: string) => {
    if (mutationRef === "verifyMagicLink") {
      return mockVerifyMagicLink;
    }

    if (mutationRef === "regenerateApiKey") {
      return mockRegenerateApiKey;
    }

    return vi.fn();
  },
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
  ConvexProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    magicLink: {
      verifyMagicLink: "verifyMagicLink",
      regenerateApiKey: "regenerateApiKey",
      getUserStatus: "getUserStatus",
    },
  },
}));

const localStorageMock = {
  getItem: vi.fn() as ReturnType<typeof vi.fn<(key: string) => string | null>>,
  setItem: vi.fn() as ReturnType<typeof vi.fn<(key: string, value: string) => void>>,
  removeItem: vi.fn() as ReturnType<typeof vi.fn<(key: string) => void>>,
  clear: vi.fn(),
};

Object.defineProperty(window, "localStorage", { value: localStorageMock });

import VerifyPageClient from "@/app/auth/verify/verify-page-client";

describe("VerifyPageClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.getItem.mockReturnValue(null);
    mockUseQuery.mockReturnValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it("shows an invalid link state when required params are missing", () => {
    render(<VerifyPageClient token={null} email={null} />);

    expect(screen.getByText("Invalid link")).toBeDefined();
    expect(
      screen.getByRole("link", { name: /request a new magic link/i }),
    ).toBeDefined();
  });

  it("verifies a magic link and shows the API key", async () => {
    mockVerifyMagicLink.mockResolvedValue({
      success: true,
      apiKey: "msa_initial_key",
      sessionToken: "session_123",
    });

    render(
      <VerifyPageClient token="token_123" email="test@example.com" />,
    );

    await waitFor(() => {
      expect(mockVerifyMagicLink).toHaveBeenCalledWith({
        email: "test@example.com",
        token: "token_123",
      });
    });

    expect(
      await screen.findByRole("heading", { name: /you're verified!/i }),
    ).toBeDefined();
    expect(screen.getByText("msa_initial_key")).toBeDefined();
    expect(localStorageMock.setItem).toHaveBeenCalledWith(
      "msa_session",
      "session_123",
    );
  });

  it("regenerates the API key after confirmation", async () => {
    const user = userEvent.setup();
    mockVerifyMagicLink.mockResolvedValue({
      success: true,
      apiKey: "msa_initial_key",
      sessionToken: "session_123",
    });
    mockRegenerateApiKey.mockResolvedValue({
      success: true,
      apiKey: "msa_regenerated_key",
    });

    render(
      <VerifyPageClient token="token_123" email="test@example.com" />,
    );

    expect(await screen.findByText("msa_initial_key")).toBeDefined();

    await user.click(
      screen.getByRole("button", { name: /regenerate api key/i }),
    );
    await user.click(screen.getByRole("button", { name: /^confirm$/i }));

    await waitFor(() => {
      expect(mockRegenerateApiKey).toHaveBeenCalledWith({
        sessionToken: "session_123",
      });
    });

    expect(await screen.findByText("msa_regenerated_key")).toBeDefined();
  });
});
