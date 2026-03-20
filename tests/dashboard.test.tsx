import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock next/navigation
const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
}));

// Mock convex/react
const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();
const mockUseAction = vi.fn();
vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
  useMutation: (...args: unknown[]) => mockUseMutation(...args),
  useAction: (...args: unknown[]) => mockUseAction(...args),
  ConvexProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Mock the Convex API module
vi.mock("@/convex/_generated/api", () => ({
  api: {
    dashboard: {
      getUserProfile: "getUserProfile",
      listMyArtifacts: "listMyArtifacts",
    },
    magicLink: {
      regenerateApiKey: "regenerateApiKey",
    },
    dashboardActions: {
      createCheckout: "createCheckout",
    },
  },
}));

const TEST_SESSION_TOKEN = "test-session-token-abc123";

// Mock localStorage
const localStorageMock = {
  getItem: vi.fn() as ReturnType<typeof vi.fn<(key: string) => string | null>>,
  setItem: vi.fn() as ReturnType<typeof vi.fn<(key: string, value: string) => void>>,
  removeItem: vi.fn() as ReturnType<typeof vi.fn<(key: string) => void>>,
  clear: vi.fn(),
};
Object.defineProperty(window, "localStorage", { value: localStorageMock });

// We'll spy on navigator.clipboard.writeText in individual tests

import DashboardPage from "@/app/dashboard/page";

describe("DashboardPage", () => {
  const mockRegenerate = vi.fn();
  const mockCreateCheckout = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.clear();
    mockUseMutation.mockReturnValue(mockRegenerate);
    mockUseAction.mockReturnValue(mockCreateCheckout);
  });

  afterEach(() => {
    cleanup();
  });

  it("redirects to /auth when no session token in localStorage", () => {
    localStorageMock.getItem.mockReturnValue(null);
    mockUseQuery.mockReturnValue(undefined);

    render(<DashboardPage />);

    expect(mockPush).toHaveBeenCalledWith("/auth");
  });

  it("shows loading state while data is loading", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockReturnValue(undefined);

    render(<DashboardPage />);

    expect(screen.getByText(/loading/i)).toBeDefined();
  });

  it("redirects when user profile says not verified", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    // First call is getUserProfile, second is listMyArtifacts
    mockUseQuery.mockImplementation(
      (queryRef: string, args: unknown) => {
        if (queryRef === "getUserProfile") {
          return { email: "test@example.com", isVerified: false, hasApiKey: false, plan: "free" };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    expect(mockPush).toHaveBeenCalledWith("/auth");
  });

  it("displays user email", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    expect(screen.getByText("test@example.com")).toBeDefined();
  });

  it("renders artifact list with id, url, and timestamps", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        if (queryRef === "listMyArtifacts") {
          return [
            {
              artifactId: "abc12345",
              url: "https://helpful-cobra-361.convex.site/a/abc12345",
              createdAt: 1710900000000,
              updatedAt: 1710900000000,
            },
            {
              artifactId: "xyz67890",
              url: "https://helpful-cobra-361.convex.site/a/xyz67890",
              createdAt: 1710800000000,
              updatedAt: 1710850000000,
            },
          ];
        }
        return [];
      },
    );

    render(<DashboardPage />);

    expect(screen.getByText("abc12345")).toBeDefined();
    expect(screen.getByText("xyz67890")).toBeDefined();
    // URLs should be rendered
    expect(
      screen.getByText(
        "https://helpful-cobra-361.convex.site/a/abc12345",
      ),
    ).toBeDefined();
  });

  it("shows empty state with guidance when no artifacts", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        if (queryRef === "listMyArtifacts") {
          return [];
        }
        return [];
      },
    );

    render(<DashboardPage />);

    expect(screen.getByText(/no artifacts yet/i)).toBeDefined();
    // Should have a link to docs
    const docsLink = screen.getByRole("link", { name: /docs|documentation|get started/i });
    expect(docsLink).toBeDefined();
  });

  it("shows plan badge for free users", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    expect(screen.getByText("Free")).toBeDefined();
  });

  it("shows plan badge for pro users", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "pro",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    expect(screen.getByText("Pro")).toBeDefined();
  });

  it("shows upgrade CTA button for free users (VAL-BILL-011, VAL-DASH-011)", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    const upgradeButton = screen.getByRole("button", { name: /upgrade to pro/i });
    expect(upgradeButton).toBeDefined();
  });

  it("upgrade button triggers checkout action", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        return [];
      },
    );
    // Mock the checkout action to return a URL
    mockCreateCheckout.mockResolvedValue("https://store.lemonsqueezy.com/checkout/custom/test-checkout");

    // Mock window.location.href setter
    const locationHrefSpy = vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      href: "http://localhost:3001/dashboard",
    } as Location);
    const hrefSetter = vi.fn();
    Object.defineProperty(window.location, "href", {
      set: hrefSetter,
      configurable: true,
    });

    render(<DashboardPage />);

    const upgradeButton = screen.getByRole("button", { name: /upgrade to pro/i });
    await user.click(upgradeButton);

    await waitFor(() => {
      expect(mockCreateCheckout).toHaveBeenCalledWith({
        sessionToken: TEST_SESSION_TOKEN,
      });
    });

    locationHrefSpy.mockRestore();
  });

  it("does NOT show upgrade CTA for pro users (VAL-DASH-012)", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "pro",
            billingPortalUrl: "https://app.lemonsqueezy.com/portal",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    // No "upgrade" text should appear for pro users
    const upgradeElements = screen.queryAllByText(/upgrade to pro/i);
    expect(upgradeElements.length).toBe(0);
  });

  it("shows billing portal link for pro users (VAL-BILL-012)", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "pro",
            billingPortalUrl: "https://app.lemonsqueezy.com/portal",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    const billingLink = screen.getByRole("link", { name: /manage billing/i });
    expect(billingLink).toBeDefined();
    expect(billingLink.getAttribute("href")).toBe("https://app.lemonsqueezy.com/portal");
    expect(billingLink.getAttribute("target")).toBe("_blank");
  });

  it("shows billing portal fallback for pro users without portal URL", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "pro",
            // No billingPortalUrl
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    // Should show fallback message
    expect(screen.getByText(/contact support for billing/i)).toBeDefined();
    // Should NOT show the manage billing link
    const billingLinks = screen.queryAllByRole("link", { name: /manage billing/i });
    expect(billingLinks.length).toBe(0);
  });

  it("does NOT show billing portal link for free users", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    const billingLinks = screen.queryAllByRole("link", { name: /manage billing/i });
    expect(billingLinks.length).toBe(0);
  });

  it("shows quota indicator for free users", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        if (queryRef === "listMyArtifacts") {
          return [
            {
              artifactId: "abc12345",
              url: "https://helpful-cobra-361.convex.site/a/abc12345",
              createdAt: 1710900000000,
              updatedAt: 1710900000000,
            },
            {
              artifactId: "xyz67890",
              url: "https://helpful-cobra-361.convex.site/a/xyz67890",
              createdAt: 1710800000000,
              updatedAt: 1710850000000,
            },
          ];
        }
        return [];
      },
    );

    render(<DashboardPage />);

    // Should show "2 of 3 artifacts" or similar
    expect(screen.getByText(/2 of 3/i)).toBeDefined();
  });

  it("shows API key regeneration button with confirmation dialog", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        return [];
      },
    );

    render(<DashboardPage />);

    // Find and click regenerate button
    const regenButton = screen.getByRole("button", {
      name: /regenerate/i,
    });
    expect(regenButton).toBeDefined();

    await user.click(regenButton);

    // Should show confirmation dialog
    expect(
      screen.getByText(/invalidate|this will/i),
    ).toBeDefined();
  });

  it("displays new API key after regeneration", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        return [];
      },
    );
    mockRegenerate.mockResolvedValue({
      success: true,
      apiKey: "msa_abc123def456",
    });

    render(<DashboardPage />);

    // Click regenerate
    const regenButton = screen.getByRole("button", {
      name: /regenerate/i,
    });
    await user.click(regenButton);

    // Confirm
    const confirmButton = screen.getByRole("button", { name: /confirm/i });
    await user.click(confirmButton);

    // Should show the new API key
    await waitFor(() => {
      expect(screen.getByText("msa_abc123def456")).toBeDefined();
    });
  });

  it("copy button copies artifact URL to clipboard", async () => {
    // Setup clipboard mock - spy on existing clipboard
    const writeTextSpy = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);

    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        if (queryRef === "listMyArtifacts") {
          return [
            {
              artifactId: "abc12345",
              url: "https://helpful-cobra-361.convex.site/a/abc12345",
              createdAt: 1710900000000,
              updatedAt: 1710900000000,
            },
          ];
        }
        return [];
      },
    );

    render(<DashboardPage />);

    // Find copy button by aria-label
    const copyButton = screen.getByLabelText(/copy url for abc12345/i);
    expect(copyButton).toBeDefined();

    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(
        "https://helpful-cobra-361.convex.site/a/abc12345",
      );
    });
  });

  it("shows human-readable timestamps", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation(
      (queryRef: string) => {
        if (queryRef === "getUserProfile") {
          return {
            email: "test@example.com",
            isVerified: true,
            hasApiKey: true,
            plan: "free",
          };
        }
        if (queryRef === "listMyArtifacts") {
          return [
            {
              artifactId: "abc12345",
              url: "https://helpful-cobra-361.convex.site/a/abc12345",
              createdAt: 1710900000000,
              updatedAt: 1710900000000,
            },
          ];
        }
        return [];
      },
    );

    render(<DashboardPage />);

    // Should NOT show raw Unix timestamps
    expect(screen.queryByText("1710900000000")).toBeNull();
    // Should show human-readable date (format may vary by locale)
    // Just verify the raw number is not displayed
  });
});
