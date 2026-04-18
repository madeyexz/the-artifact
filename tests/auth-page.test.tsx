import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockSignIn = vi.fn();
const mockPush = vi.fn();
const mockUseConvexAuth = vi.fn();

vi.mock("next/navigation", async () => {
  const actual = await vi.importActual<typeof import("next/navigation")>(
    "next/navigation",
  );

  return {
    ...actual,
    useRouter: () => ({ push: mockPush }),
    usePathname: () => "/auth",
  };
});

vi.mock("@convex-dev/auth/react", () => ({
  useAuthActions: () => ({
    signIn: mockSignIn,
  }),
}));

vi.mock("convex/react", () => ({
  useConvexAuth: () => mockUseConvexAuth(),
  ConvexProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import AuthPage from "@/app/auth/page";

describe("AuthPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseConvexAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
    });
    mockSignIn.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders GitHub and Google sign-in CTAs instead of the email form", () => {
    render(<AuthPage />);

    expect(
      screen.getByRole("heading", { name: /sign in/i }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: /continue with github/i }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: /continue with google/i }),
    ).toBeDefined();
    expect(screen.queryByLabelText(/email address/i)).toBeNull();
    expect(screen.queryByText(/send magic link/i)).toBeNull();
  });

  it("starts GitHub OAuth when the GitHub CTA is clicked", async () => {
    const user = userEvent.setup();

    render(<AuthPage />);

    await user.click(
      screen.getByRole("button", { name: /continue with github/i }),
    );

    expect(mockSignIn).toHaveBeenCalledWith(
      "github",
      expect.objectContaining({ redirectTo: "/dashboard" }),
    );
  });

  it("starts Google OAuth when the Google CTA is clicked", async () => {
    const user = userEvent.setup();

    render(<AuthPage />);

    await user.click(
      screen.getByRole("button", { name: /continue with google/i }),
    );

    expect(mockSignIn).toHaveBeenCalledWith(
      "google",
      expect.objectContaining({ redirectTo: "/dashboard" }),
    );
  });

  it("redirects authenticated users to the dashboard", () => {
    mockUseConvexAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
    });

    render(<AuthPage />);

    expect(mockPush).toHaveBeenCalledWith("/dashboard");
  });
});
