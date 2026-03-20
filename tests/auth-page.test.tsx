import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Mock convex/react
const mockRequestMagicLink = vi.fn();
vi.mock("convex/react", () => ({
  useMutation: () => mockRequestMagicLink,
  useQuery: () => undefined,
  ConvexProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Mock the Convex API module
vi.mock("@/convex/_generated/api", () => ({
  api: {
    magicLink: {
      requestMagicLink: "requestMagicLink",
      verifyMagicLink: "verifyMagicLink",
      regenerateApiKey: "regenerateApiKey",
      getUserStatus: "getUserStatus",
    },
  },
}));

import AuthPage from "@/app/auth/page";

describe("AuthPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequestMagicLink.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the sign in form", () => {
    render(<AuthPage />);
    expect(screen.getByText("Sign in")).toBeDefined();
    expect(screen.getByLabelText("Email address")).toBeDefined();
    expect(screen.getByRole("button", { name: "Send magic link" })).toBeDefined();
  });

  it("shows validation error for empty email", async () => {
    render(<AuthPage />);
    const submitButton = screen.getByRole("button", { name: "Send magic link" });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText("Email is required")).toBeDefined();
    });
    expect(mockRequestMagicLink).not.toHaveBeenCalled();
  });

  it("shows validation error for invalid email format", async () => {
    const user = userEvent.setup();
    render(<AuthPage />);

    const emailInput = screen.getByLabelText("Email address");
    await user.type(emailInput, "not-an-email");

    const submitButton = screen.getByRole("button", { name: "Send magic link" });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
      expect(
        screen.getByText("Please enter a valid email address"),
      ).toBeDefined();
    });
    expect(mockRequestMagicLink).not.toHaveBeenCalled();
  });

  it("shows validation error for email without domain", async () => {
    const user = userEvent.setup();
    render(<AuthPage />);

    const emailInput = screen.getByLabelText("Email address");
    await user.type(emailInput, "user@");

    const submitButton = screen.getByRole("button", { name: "Send magic link" });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeDefined();
    });
    expect(mockRequestMagicLink).not.toHaveBeenCalled();
  });

  it("submits valid email and shows success message", async () => {
    const user = userEvent.setup();
    render(<AuthPage />);

    const emailInput = screen.getByLabelText("Email address");
    await user.type(emailInput, "test@example.com");

    const submitButton = screen.getByRole("button", { name: "Send magic link" });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText("Check your email")).toBeDefined();
      expect(screen.getByText(/test@example.com/)).toBeDefined();
    });
    expect(mockRequestMagicLink).toHaveBeenCalledWith({
      email: "test@example.com",
    });
  });

  it("clears error when user starts typing", async () => {
    const user = userEvent.setup();
    render(<AuthPage />);

    // Submit empty to get error
    const submitButton = screen.getByRole("button", { name: "Send magic link" });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(screen.getByText("Email is required")).toBeDefined();
    });

    // Start typing
    const emailInput = screen.getByLabelText("Email address");
    await user.type(emailInput, "t");

    // Error should be cleared
    expect(screen.queryByText("Email is required")).toBeNull();
  });

  it("shows error when mutation fails", async () => {
    mockRequestMagicLink.mockRejectedValue(new Error("Network error"));

    const user = userEvent.setup();
    render(<AuthPage />);

    const emailInput = screen.getByLabelText("Email address");
    await user.type(emailInput, "test@example.com");

    const submitButton = screen.getByRole("button", { name: "Send magic link" });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(
        screen.getByText("Something went wrong. Please try again."),
      ).toBeDefined();
    });
  });
});
