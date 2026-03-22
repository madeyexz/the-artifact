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

  it("renders a GitHub sign-in CTA instead of the email form", () => {
    render(<AuthPage />);

    expect(screen.getByText("Sign in")).toBeDefined();
    expect(
      screen.getByRole("button", { name: /continue with github/i }),
    ).toBeDefined();
    expect(screen.queryByLabelText(/email address/i)).toBeNull();
    expect(screen.queryByText(/send magic link/i)).toBeNull();
  });

  it("starts GitHub OAuth when the CTA is clicked", async () => {
    const user = userEvent.setup();

    render(<AuthPage />);

    await user.click(
      screen.getByRole("button", { name: /continue with github/i }),
    );

    expect(mockSignIn).toHaveBeenCalled();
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
