"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

type VerifyPageClientProps = {
  token: string | null;
  email: string | null;
};

export default function VerifyPageClient({
  token,
  email,
}: VerifyPageClientProps) {
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const hasVerified = useRef(false);

  const verifyMagicLink = useMutation(api.magicLink.verifyMagicLink);
  const regenerateApiKey = useMutation(api.magicLink.regenerateApiKey);

  useEffect(() => {
    const stored = localStorage.getItem("msa_session");
    if (stored) {
      setSessionToken(stored);
    }
  }, []);

  const userStatus = useQuery(
    api.magicLink.getUserStatus,
    sessionToken ? { sessionToken } : "skip",
  );

  const doVerify = useCallback(async () => {
    if (!token || !email || hasVerified.current) {
      return;
    }

    hasVerified.current = true;
    setIsVerifying(true);

    try {
      const result = await verifyMagicLink({ email, token });
      if (result.success && result.sessionToken) {
        setSessionToken(result.sessionToken);
        localStorage.setItem("msa_session", result.sessionToken);
        setVerified(true);
        if (result.apiKey) {
          setApiKey(result.apiKey);
        }
      } else {
        setError(result.error || "Verification failed");
      }
    } catch {
      setError("Something went wrong during verification");
    } finally {
      setIsVerifying(false);
    }
  }, [email, token, verifyMagicLink]);

  useEffect(() => {
    void doVerify();
  }, [doVerify]);

  async function handleCopy() {
    if (!apiKey) {
      return;
    }

    try {
      await navigator.clipboard.writeText(apiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for environments without clipboard API
    }
  }

  async function handleRegenerate() {
    if (!sessionToken) {
      return;
    }

    setIsRegenerating(true);
    setShowRegenConfirm(false);

    try {
      const result = await regenerateApiKey({ sessionToken });
      if (result.success && result.apiKey) {
        setApiKey(result.apiKey);
        setCopied(false);
      } else {
        setError(result.error || "Regeneration failed");
      }
    } catch {
      setError("Something went wrong during key regeneration");
    } finally {
      setIsRegenerating(false);
    }
  }

  if (!token || !email) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full mx-auto p-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
            <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <svg
                className="w-6 h-6 text-red-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Invalid link
            </h1>
            <p className="text-gray-600">
              This verification link is invalid or incomplete.
            </p>
            <a
              href="/auth"
              className="inline-block mt-4 text-blue-600 hover:text-blue-800"
            >
              Request a new magic link
            </a>
          </div>
        </div>
      </main>
    );
  }

  if (isVerifying) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full mx-auto p-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
            <div className="mx-auto w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Verifying...
            </h1>
            <p className="text-gray-600">
              Please wait while we verify your magic link.
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full mx-auto p-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
            <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <svg
                className="w-6 h-6 text-red-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Verification failed
            </h1>
            <p className="text-gray-600 mb-4">{error}</p>
            <a
              href="/auth"
              className="inline-block text-blue-600 hover:text-blue-800"
            >
              Request a new magic link
            </a>
          </div>
        </div>
      </main>
    );
  }

  if (verified && apiKey) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-lg w-full mx-auto p-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8">
            <div className="text-center mb-6">
              <div className="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-4">
                <svg
                  className="w-6 h-6 text-green-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-gray-900 mb-2">
                You&apos;re verified!
              </h1>
              <p className="text-gray-600">
                Your email has been verified. Here is your API key.
              </p>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4 mb-6">
              <div className="flex items-start">
                <svg
                  className="w-5 h-5 text-yellow-600 mr-2 flex-shrink-0 mt-0.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
                <p className="text-sm text-yellow-800">
                  <strong>Copy this key now!</strong> It will not be shown
                  again. If you lose it, you&apos;ll need to regenerate a new
                  one.
                </p>
              </div>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Your API Key
              </label>
              <div className="flex items-center gap-2">
                <code className="flex-1 bg-gray-100 border border-gray-200 rounded-md px-3 py-2 text-sm font-mono text-gray-900 break-all">
                  {apiKey}
                </code>
                <button
                  onClick={handleCopy}
                  className="px-3 py-2 bg-gray-100 border border-gray-200 rounded-md hover:bg-gray-200 transition-colors text-sm"
                  title="Copy to clipboard"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4">
              <h2 className="text-sm font-medium text-gray-700 mb-2">
                Quick start
              </h2>
              <pre className="bg-gray-900 text-green-400 rounded-md p-4 text-sm overflow-x-auto">
                {`curl -X POST \\
  -H "Authorization: Bearer ${apiKey}" \\
  -H "Content-Type: text/html" \\
  -d '<h1>Hello World</h1>' \\
  ${process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "YOUR_CONVEX_SITE_URL"}/v1/artifacts`}
              </pre>
            </div>

            <div className="mt-6 flex items-center justify-between">
              <div>
                {!showRegenConfirm ? (
                  <button
                    onClick={() => setShowRegenConfirm(true)}
                    className="text-sm text-gray-500 hover:text-gray-700"
                  >
                    Regenerate API key
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-red-600">
                      This will invalidate your current key.
                    </span>
                    <button
                      onClick={handleRegenerate}
                      disabled={isRegenerating}
                      className="text-sm bg-red-600 text-white px-3 py-1 rounded-md hover:bg-red-700 disabled:opacity-50"
                    >
                      {isRegenerating ? "Regenerating..." : "Confirm"}
                    </button>
                    <button
                      onClick={() => setShowRegenConfirm(false)}
                      className="text-sm text-gray-500 hover:text-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              <a
                href="/dashboard"
                className="text-sm text-blue-600 hover:text-blue-800 font-medium"
              >
                Go to Dashboard &rarr;
              </a>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (verified && !apiKey) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full mx-auto p-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
            <div className="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <svg
                className="w-6 h-6 text-green-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Welcome back!
            </h1>
            <p className="text-gray-600 mb-6">
              You&apos;re signed in as <strong>{email}</strong>. Your existing
              API key is still active.
            </p>
            <a
              href="/dashboard"
              className="inline-block bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition-colors font-medium"
            >
              Go to Dashboard
            </a>
          </div>
        </div>
      </main>
    );
  }

  if (userStatus?.isVerified) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full mx-auto p-8">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
            <div className="mx-auto w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mb-4">
              <svg
                className="w-6 h-6 text-blue-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Already verified
            </h1>
            <p className="text-gray-600 mb-4">
              Your email <strong>{email}</strong> is already verified. Your API
              key was shown once at verification time and cannot be retrieved.
            </p>

            <a
              href="/dashboard"
              className="inline-block bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 transition-colors font-medium mb-4"
            >
              Go to Dashboard
            </a>

            <div className="border-t border-gray-200 pt-4 mt-4">
              {!showRegenConfirm ? (
                <button
                  onClick={() => setShowRegenConfirm(true)}
                  className="text-blue-600 hover:text-blue-800 text-sm"
                >
                  Need a new API key? Regenerate it
                </button>
              ) : (
                <div className="mt-2 p-4 bg-red-50 border border-red-200 rounded-md">
                  <p className="text-sm text-red-600 mb-2">
                    This will invalidate your current API key.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={handleRegenerate}
                      disabled={isRegenerating}
                      className="text-sm bg-red-600 text-white px-3 py-1 rounded-md hover:bg-red-700 disabled:opacity-50"
                    >
                      {isRegenerating ? "Regenerating..." : "Confirm regeneration"}
                    </button>
                    <button
                      onClick={() => setShowRegenConfirm(false)}
                      className="text-sm text-gray-500 hover:text-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full mx-auto p-8">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
          <div className="mx-auto w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    </main>
  );
}
