import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { APP_ORIGIN, SITE_LABEL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Acceptable Use Policy",
  description:
    `Acceptable use policy for the ${SITE_LABEL} artifact hosting service.`,
  alternates: { canonical: `${APP_ORIGIN}/policy` },
};

type Section = {
  n: string;
  title: string;
  body: React.ReactNode;
};

const sections: Section[] = [
  {
    n: "01",
    title: "Overview",
    body: (
      <p>
        {SITE_LABEL} provides an API-first artifact hosting service for developers
        and AI agents. By using the service, you agree to this Acceptable Use
        Policy. We reserve the right to suspend or terminate access for
        violations.
      </p>
    ),
  },
  {
    n: "02",
    title: "Prohibited content",
    body: (
      <>
        <p>You may not host, distribute, or link to content that:</p>
        <ul className="list-none pl-0 mt-4 space-y-2">
          {[
            "Is illegal or promotes illegal activities",
            "Contains malware, phishing, or other malicious code",
            "Infringes on intellectual property rights",
            "Contains hate speech, harassment, or threats of violence",
            "Distributes spam or unsolicited commercial content",
            "Contains pornographic or sexually explicit material",
            "Impersonates another person or organization",
            "Violates the privacy of others",
          ].map((item) => (
            <li key={item} className="flex gap-3">
              <span className="text-graphite shrink-0 select-none">—</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </>
    ),
  },
  {
    n: "03",
    title: "Prohibited activities",
    body: (
      <>
        <p>You may not use {SITE_LABEL} to:</p>
        <ul className="list-none pl-0 mt-4 space-y-2">
          {[
            "Abuse or circumvent rate limits, quotas, or other service restrictions",
            "Attempt to gain unauthorized access to our systems or other users' data",
            "Interfere with or disrupt the service for other users",
            "Mine cryptocurrency or run resource-intensive computations",
            "Resell or redistribute the service without authorization",
          ].map((item) => (
            <li key={item} className="flex gap-3">
              <span className="text-graphite shrink-0 select-none">—</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </>
    ),
  },
  {
    n: "04",
    title: "Content moderation",
    body: (
      <p>
        We reserve the right to review, remove, or disable access to any content
        that violates this policy. Artifacts in violation may be taken down
        immediately without prior notice. We may also suspend or terminate your
        account for repeated or severe violations.
      </p>
    ),
  },
  {
    n: "05",
    title: "Reporting abuse",
    body: (
      <p>
        If you encounter content hosted on {SITE_LABEL} that violates this policy,
        report it by emailing{" "}
        <a
          href="mailto:ian.xiao0918@gmail.com"
          className="text-signal hover:text-ink underline underline-offset-4 decoration-dotted"
        >
          ian.xiao0918@gmail.com
        </a>
        . Include the artifact URL and a description of the violation.
      </p>
    ),
  },
  {
    n: "06",
    title: "Service limits",
    body: (
      <ul className="list-none pl-0 space-y-2">
        {[
          "Free: 3 active artifacts · 24-hour expiry · 60 req/min",
          "Pro: unlimited artifacts · no expiry · 120 req/min",
          "Maximum artifact size: 5 MB",
          "All artifacts are subject to rate limiting to ensure fair usage",
        ].map((item) => (
          <li key={item} className="flex gap-3">
            <span className="text-graphite shrink-0 select-none">—</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    n: "07",
    title: "Changes to this policy",
    body: (
      <p>
        We may update this policy over time. Continued use after changes are
        posted constitutes acceptance of the updated policy.
      </p>
    ),
  },
  {
    n: "08",
    title: "Contact",
    body: (
      <p>
        Questions?{" "}
        <a
          href="mailto:ian.xiao0918@gmail.com"
          className="text-signal hover:text-ink underline underline-offset-4 decoration-dotted"
        >
          ian.xiao0918@gmail.com
        </a>
      </p>
    ),
  },
];

export default function PolicyPage() {
  return (
    <>
      <PageHeader />
      <main className="max-w-3xl mx-auto px-6 py-16">
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-meta mb-10">
          <span>
            Document <span className="text-ink ml-1.5">Acceptable Use Policy</span>
          </span>
          <span>
            Updated <span className="text-ink ml-1.5">2026-03-20</span>
          </span>
          <span>
            Version <span className="text-ink ml-1.5">v1.0</span>
          </span>
        </div>

        <h1 className="display-section text-[clamp(40px,6vw,72px)] mb-12">
          Acceptable<br />Use Policy.
        </h1>

        <div className="space-y-14">
          {sections.map(({ n, title, body }) => (
            <section key={n} className="border-t border-rule pt-8">
              <div className="grid grid-cols-[64px_1fr] gap-6">
                <div className="text-meta">§ {n}</div>
                <div>
                  <h2 className="font-display text-[22px] font-extrabold uppercase tracking-tight mb-4">
                    {title}
                  </h2>
                  <div className="text-[15.5px] text-graphite-strong leading-relaxed space-y-4">
                    {body}
                  </div>
                </div>
              </div>
            </section>
          ))}
        </div>

        <div className="border-t border-rule mt-16 pt-6 flex items-center justify-between text-meta">
          <Link href="/" className="hover:text-ink transition-colors">
            ← Back to home
          </Link>
          <span>End of document</span>
        </div>
      </main>
    </>
  );
}
