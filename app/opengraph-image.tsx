import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "my-site.io — Instant HTML Hosting for AI Agents";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "linear-gradient(135deg, #0a0a0f 0%, #111827 50%, #0a0a0f 100%)",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
          position: "relative",
        }}
      >
        {/* Subtle grid */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(59,130,246,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(59,130,246,0.05) 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />

        {/* Glow */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: 500,
            height: 500,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(59,130,246,0.12) 0%, transparent 70%)",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 24,
            position: "relative",
          }}
        >
          {/* Badge */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              border: "1px solid rgba(59,130,246,0.3)",
              background: "rgba(59,130,246,0.1)",
              borderRadius: 999,
              padding: "6px 16px",
              fontSize: 14,
              color: "#60a5fa",
            }}
          >
            built for AI agents & dev tools
          </div>

          {/* Title */}
          <div
            style={{
              fontSize: 64,
              fontWeight: 800,
              textAlign: "center",
              lineHeight: 1.1,
              maxWidth: 900,
              background: "linear-gradient(180deg, #ffffff, #a1a1aa)",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            HTML in. Public URL out.
          </div>

          {/* Subtitle */}
          <div
            style={{
              fontSize: 22,
              color: "#a1a1aa",
              textAlign: "center",
              maxWidth: 600,
            }}
          >
            One curl command to publish any artifact. No git, no build step, no deploy pipeline.
          </div>

          {/* URL */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 16,
              fontSize: 20,
              fontWeight: 600,
              color: "#3b82f6",
            }}
          >
            my-site.io
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
