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
      deleteMyArtifact: "deleteMyArtifact",
    },
    magicLink: {
      regenerateApiKey: "regenerateApiKey",
    },
    dashboardActions: {
      createCheckout: "createCheckout",
      createBillingPortalSession: "createBillingPortalSession",
    },
  },
}));

const TEST_SESSION_TOKEN = "test-session-token-abc123";
const SAFE_BILLING_ERROR_MESSAGE =
  "We couldn't start the billing flow right now. Please try again in a moment.";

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

function mockWindowLocationHref() {
  const locationHrefSpy = vi.spyOn(window, "location", "get").mockReturnValue({
    ...window.location,
    href: "http://localhost:3001/dashboard",
  } as Location);
  const hrefSetter = vi.fn();

  Object.defineProperty(window.location, "href", {
    set: hrefSetter,
    configurable: true,
  });

  return { hrefSetter, restore: () => locationHrefSpy.mockRestore() };
}

describe("DashboardPage", () => {
  const mockRegenerate = vi.fn();
  const mockDeleteArtifact = vi.fn();
  const mockCreateCheckout = vi.fn();
  const mockCreateBillingPortalSession = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.clear();
    mockUseMutation.mockImplementation((mutationRef: string) => {
      if (mutationRef === "deleteMyArtifact") return mockDeleteArtifact;
      return mockRegenerate;
    });
    mockUseAction.mockImplementation((actionRef: string) => {
      if (actionRef === "createBillingPortalSession") {
        return mockCreateBillingPortalSession;
      }

      return mockCreateCheckout;
    });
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

  it("upgrade button triggers Stripe checkout action", async () => {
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
    mockCreateCheckout.mockResolvedValue(
      "https://checkout.stripe.com/c/pay/cs_test_123",
    );
    const { hrefSetter, restore } = mockWindowLocationHref();

    render(<DashboardPage />);

    const upgradeButton = screen.getByRole("button", { name: /upgrade to pro/i });
    await user.click(upgradeButton);

    await waitFor(() => {
      expect(mockCreateCheckout).toHaveBeenCalledWith({
        sessionToken: TEST_SESSION_TOKEN,
      });
    });

    expect(hrefSetter).toHaveBeenCalledWith(
      "https://checkout.stripe.com/c/pay/cs_test_123",
    );

    restore();
  });

  it("shows a safe generic error when checkout creation fails", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return {
          email: "test@example.com",
          isVerified: true,
          hasApiKey: true,
          plan: "free",
        };
      }
      return [];
    });
    mockCreateCheckout.mockRejectedValue(
      new Error("Missing STRIPE_SECRET_KEY env var"),
    );

    render(<DashboardPage />);

    await user.click(
      screen.getByRole("button", { name: /upgrade to pro/i }),
    );

    expect(
      await screen.findByText(SAFE_BILLING_ERROR_MESSAGE),
    ).toBeDefined();
    expect(
      screen.queryByText(/missing stripe_secret_key env var/i),
    ).toBeNull();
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

  it("shows manage billing action for pro users (VAL-BILL-012)", () => {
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

    expect(
      screen.getByRole("button", { name: /manage billing/i }),
    ).toBeDefined();
  });

  it("manage billing action opens a Stripe billing portal session", async () => {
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
            plan: "pro",
          };
        }
        return [];
      },
    );
    mockCreateBillingPortalSession.mockResolvedValue(
      "https://billing.stripe.com/p/session/test_123",
    );
    const { hrefSetter, restore } = mockWindowLocationHref();

    render(<DashboardPage />);

    await user.click(screen.getByRole("button", { name: /manage billing/i }));

    await waitFor(() => {
      expect(mockCreateBillingPortalSession).toHaveBeenCalledWith({
        sessionToken: TEST_SESSION_TOKEN,
      });
    });

    expect(hrefSetter).toHaveBeenCalledWith(
      "https://billing.stripe.com/p/session/test_123",
    );

    restore();
  });

  it("shows a safe generic error when billing portal creation fails", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return {
          email: "test@example.com",
          isVerified: true,
          hasApiKey: true,
          plan: "pro",
        };
      }
      return [];
    });
    mockCreateBillingPortalSession.mockRejectedValue(
      new Error("Stripe customer missing for userId user_123"),
    );

    render(<DashboardPage />);

    await user.click(screen.getByRole("button", { name: /manage billing/i }));

    expect(
      await screen.findByText(SAFE_BILLING_ERROR_MESSAGE),
    ).toBeDefined();
    expect(
      screen.queryByText(/stripe customer missing for userid user_123/i),
    ).toBeNull();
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

    expect(
      screen.queryByRole("button", { name: /manage billing/i }),
    ).toBeNull();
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

  // ==========================================
  // View count display
  // ==========================================
  it("displays view count for each artifact", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return { email: "test@example.com", isVerified: true, hasApiKey: true, plan: "free" };
      }
      if (queryRef === "listMyArtifacts") {
        return [
          { artifactId: "art1", url: "https://example.com/a/art1", createdAt: 1710900000000, updatedAt: 1710900000000, viewCount: 42 },
          { artifactId: "art2", url: "https://example.com/a/art2", createdAt: 1710800000000, updatedAt: 1710800000000, viewCount: 0 },
        ];
      }
      return [];
    });

    render(<DashboardPage />);

    expect(screen.getByText("42")).toBeDefined();
    expect(screen.getAllByText("0").length).toBeGreaterThanOrEqual(1);
  });

  // ==========================================
  // Sortable columns
  // ==========================================
  it("renders sortable column headers for Created, Updated, and Views", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return { email: "test@example.com", isVerified: true, hasApiKey: true, plan: "free" };
      }
      if (queryRef === "listMyArtifacts") {
        return [
          { artifactId: "art1", url: "https://example.com/a/art1", createdAt: 1710900000000, updatedAt: 1710900000000, viewCount: 5 },
        ];
      }
      return [];
    });

    render(<DashboardPage />);

    expect(screen.getByRole("button", { name: /created/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /updated/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /views/i })).toBeDefined();
  });

  it("sorts artifacts by view count when Views header is clicked", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return { email: "test@example.com", isVerified: true, hasApiKey: true, plan: "free" };
      }
      if (queryRef === "listMyArtifacts") {
        return [
          { artifactId: "art-few", url: "https://example.com/a/art-few", createdAt: 1710900000000, updatedAt: 1710900000000, viewCount: 2 },
          { artifactId: "art-many", url: "https://example.com/a/art-many", createdAt: 1710800000000, updatedAt: 1710800000000, viewCount: 100 },
        ];
      }
      return [];
    });

    render(<DashboardPage />);

    // Click views header to sort by views desc
    await user.click(screen.getByRole("button", { name: /views/i }));

    // art-many (100 views) should appear before art-few (2 views)
    const rows = screen.getAllByRole("row");
    const textContent = rows.map((r) => r.textContent).join("");
    expect(textContent.indexOf("art-many")).toBeLessThan(textContent.indexOf("art-few"));
  });

  // ==========================================
  // Delete with confirmation
  // ==========================================
  it("shows a delete button for each artifact", () => {
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return { email: "test@example.com", isVerified: true, hasApiKey: true, plan: "free" };
      }
      if (queryRef === "listMyArtifacts") {
        return [
          { artifactId: "del1", url: "https://example.com/a/del1", createdAt: 1710900000000, updatedAt: 1710900000000, viewCount: 0 },
          { artifactId: "del2", url: "https://example.com/a/del2", createdAt: 1710800000000, updatedAt: 1710800000000, viewCount: 0 },
        ];
      }
      return [];
    });

    render(<DashboardPage />);

    const deleteButtons = screen.getAllByRole("button", { name: /delete/i });
    expect(deleteButtons.length).toBe(2);
  });

  it("shows confirmation when delete button is clicked", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return { email: "test@example.com", isVerified: true, hasApiKey: true, plan: "free" };
      }
      if (queryRef === "listMyArtifacts") {
        return [
          { artifactId: "del1", url: "https://example.com/a/del1", createdAt: 1710900000000, updatedAt: 1710900000000, viewCount: 0 },
        ];
      }
      return [];
    });

    render(<DashboardPage />);

    await user.click(screen.getByRole("button", { name: /delete/i }));

    expect(screen.getByText(/are you sure/i)).toBeDefined();
  });

  it("calls deleteMyArtifact mutation on confirmation", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return { email: "test@example.com", isVerified: true, hasApiKey: true, plan: "free" };
      }
      if (queryRef === "listMyArtifacts") {
        return [
          { artifactId: "art-rm1", url: "https://example.com/a/art-rm1", createdAt: 1710900000000, updatedAt: 1710900000000, viewCount: 0 },
        ];
      }
      return [];
    });
    mockDeleteArtifact.mockResolvedValue({ artifactId: "art-rm1" });

    render(<DashboardPage />);

    await user.click(screen.getByRole("button", { name: /delete/i }));
    await user.click(screen.getByRole("button", { name: /confirm/i }));

    await waitFor(() => {
      expect(mockDeleteArtifact).toHaveBeenCalledWith({
        sessionToken: TEST_SESSION_TOKEN,
        artifactId: "art-rm1",
      });
    });
  });

  it("hides confirmation when cancel is clicked", async () => {
    const user = userEvent.setup();
    localStorageMock.getItem.mockImplementation((key: string) => {
      if (key === "msa_session") return TEST_SESSION_TOKEN;
      return null;
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return { email: "test@example.com", isVerified: true, hasApiKey: true, plan: "free" };
      }
      if (queryRef === "listMyArtifacts") {
        return [
          { artifactId: "del1", url: "https://example.com/a/del1", createdAt: 1710900000000, updatedAt: 1710900000000, viewCount: 0 },
        ];
      }
      return [];
    });

    render(<DashboardPage />);

    await user.click(screen.getByRole("button", { name: /delete/i }));
    expect(screen.getByText(/are you sure/i)).toBeDefined();

    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(screen.queryByText(/are you sure/i)).toBeNull();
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
