import { JetBrains_Mono } from "next/font/google";

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400"],
});

export function SiteFooter() {
  return (
    <footer className="border-t border-site-border py-6 px-6">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        <p className={`text-xs text-site-text-dim ${jetbrainsMono.className}`}>
          <span className="text-site-blue">my-site.io</span>
          <span className="mx-2">/</span>
          {new Date().getFullYear()}
        </p>
      </div>
    </footer>
  );
}
