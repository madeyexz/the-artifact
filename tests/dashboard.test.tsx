import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockPush = vi.fn();
const mockUseQuery = vi.fn();
const mockUseMutation = vi.fn();
const mockUseAction = vi.fn();
const mockUseConvexAuth = vi.fn();
const mockSignOut = vi.fn();

vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>(
    "next/navigation",
  );

  return {
    ...actual,
    useRouter: () => ({ push: mockPush }),
    usePathname: () => "/dashboard",
  };
});

vi.mock("@convex-dev/auth/react", () => ({
  useAuthActions: () => ({
    signOut: mockSignOut,
  }),
}));

vi.mock("convex/react", () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
  useMutation: (...args: unknown[]) => mockUseMutation(...args),
  useAction: (...args: unknown[]) => mockUseAction(...args),
  useConvexAuth: () => mockUseConvexAuth(),
  ConvexProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    dashboard: {
      getUserProfile: "getUserProfile",
      listMyArtifacts: "listMyArtifacts",
      deleteMyArtifact: "deleteMyArtifact",
    },
    apiKeys: {
      generate: "generateApiKey",
      regenerate: "regenerateApiKey",
    },
    users: {
      ensureCurrentUser: "ensureCurrentUser",
    },
    dashboardActions: {
      createCheckout: "createCheckout",
      createBillingPortalSession: "createBillingPortalSession",
    },
  },
}));

import DashboardPage from "@/app/dashboard/page";

describe("DashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseConvexAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
    });
    mockUseMutation.mockReturnValue(vi.fn());
    mockUseAction.mockReturnValue(vi.fn());
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return null;
      }
      return [];
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("redirects unauthenticated users to /auth", () => {
    render(<DashboardPage />);

    expect(mockPush).toHaveBeenCalledWith("/auth");
  });

  it("shows a loading state while auth is loading", () => {
    mockUseConvexAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: true,
    });

    render(<DashboardPage />);

    expect(screen.getByText(/loading/i)).toBeDefined();
  });

  it("renders dashboard data for authenticated users without reading localStorage", () => {
    mockUseConvexAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return {
          email: "octocat@example.com",
          isVerified: true,
          hasApiKey: false,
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
            viewCount: 2,
          },
        ];
      }
      return [];
    });

    render(<DashboardPage />);

    expect(screen.getByText("octocat@example.com")).toBeDefined();
    expect(screen.getAllByText("abc12345").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText("https://helpful-cobra-361.convex.site/a/abc12345")
        .length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("signs out through Convex Auth", async () => {
    const user = userEvent.setup();
    mockUseConvexAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
    });
    mockUseQuery.mockImplementation((queryRef: string) => {
      if (queryRef === "getUserProfile") {
        return {
          email: "octocat@example.com",
          isVerified: true,
          hasApiKey: false,
          plan: "free",
        };
      }
      return [];
    });

    render(<DashboardPage />);

    await user.click(screen.getByRole("button", { name: /log out/i }));

    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalled();
    });
  });
});
