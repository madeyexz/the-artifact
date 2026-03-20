import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Acceptable Use Policy — mysite-artifact",
  description: "Acceptable use policy for mysite-artifact hosting service",
};

export default function PolicyPage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-12">
      <Link
        href="/"
        className="text-blue-600 hover:underline text-sm mb-8 inline-block"
      >
        ← Back to home
      </Link>

      <h1 className="text-3xl font-bold mb-6">Acceptable Use Policy</h1>
      <p className="text-sm text-gray-500 mb-8">
        Last updated: March 20, 2026
      </p>

      <div className="prose prose-gray max-w-none space-y-6">
        <section>
          <h2 className="text-xl font-semibold mb-3">1. Overview</h2>
          <p className="text-gray-700 leading-relaxed">
            mysite-artifact provides an API-first static hosting service for
            developers and AI agents. By using our service, you agree to comply
            with this Acceptable Use Policy. We reserve the right to suspend or
            terminate access for violations.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">2. Prohibited Content</h2>
          <p className="text-gray-700 leading-relaxed mb-2">
            You may not use mysite-artifact to host, distribute, or link to
            content that:
          </p>
          <ul className="list-disc pl-6 text-gray-700 space-y-1">
            <li>Is illegal or promotes illegal activities</li>
            <li>Contains malware, phishing, or other malicious code</li>
            <li>Infringes on intellectual property rights</li>
            <li>Contains hate speech, harassment, or threats of violence</li>
            <li>Distributes spam or unsolicited commercial content</li>
            <li>Contains pornographic or sexually explicit material</li>
            <li>Impersonates another person or organization</li>
            <li>Violates the privacy of others</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">
            3. Prohibited Activities
          </h2>
          <p className="text-gray-700 leading-relaxed mb-2">
            You may not use mysite-artifact to:
          </p>
          <ul className="list-disc pl-6 text-gray-700 space-y-1">
            <li>
              Abuse or circumvent rate limits, quotas, or other service
              restrictions
            </li>
            <li>
              Attempt to gain unauthorized access to our systems or other users&apos;
              data
            </li>
            <li>
              Interfere with or disrupt the service for other users
            </li>
            <li>
              Use the service for cryptocurrency mining or other
              resource-intensive activities
            </li>
            <li>
              Resell or redistribute the service without authorization
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">
            4. Content Moderation
          </h2>
          <p className="text-gray-700 leading-relaxed">
            We reserve the right to review, remove, or disable access to any
            content that violates this policy. Artifacts found to be in
            violation may be taken down immediately without prior notice. We may
            also suspend or terminate your account for repeated or severe
            violations.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">5. Reporting Abuse</h2>
          <p className="text-gray-700 leading-relaxed">
            If you encounter content hosted on mysite-artifact that violates
            this policy, please report it by contacting us at{" "}
            <a
              href="mailto:abuse@mysite-artifact.io"
              className="text-blue-600 hover:underline"
            >
              abuse@mysite-artifact.io
            </a>
            . Include the artifact URL and a description of the violation. We
            will review all reports and take appropriate action.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">
            6. Service Limits
          </h2>
          <ul className="list-disc pl-6 text-gray-700 space-y-1">
            <li>
              Free tier: up to 3 active artifacts, 24-hour expiration, rate
              limits apply
            </li>
            <li>
              Pro tier: higher artifact limits, no automatic expiration,
              increased rate limits
            </li>
            <li>Maximum artifact size: 5MB per artifact</li>
            <li>
              All artifacts are subject to rate limiting to ensure fair usage
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">
            7. Changes to This Policy
          </h2>
          <p className="text-gray-700 leading-relaxed">
            We may update this policy from time to time. Continued use of the
            service after changes are posted constitutes acceptance of the
            updated policy.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">8. Contact</h2>
          <p className="text-gray-700 leading-relaxed">
            Questions about this policy? Contact us at{" "}
            <a
              href="mailto:support@mysite-artifact.io"
              className="text-blue-600 hover:underline"
            >
              support@mysite-artifact.io
            </a>
            .
          </p>
        </section>
      </div>

      <footer className="mt-12 pt-6 border-t border-gray-200 text-sm text-gray-500">
        <Link href="/" className="hover:underline">
          mysite-artifact
        </Link>
        {" · "}
        <span>Acceptable Use Policy</span>
      </footer>
    </main>
  );
}
