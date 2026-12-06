import { ImageResponse } from "next/og";

export const alt = "Marquee — Tonight's feature.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a0a0c",
          position: "relative",
        }}
      >
        {/* corner glow */}
        <div
          style={{
            position: "absolute",
            top: -180,
            left: -120,
            width: 620,
            height: 620,
            borderRadius: 999,
            background:
              "radial-gradient(circle, rgba(232,163,61,0.22) 0%, rgba(232,163,61,0) 70%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -220,
            right: -140,
            width: 700,
            height: 700,
            borderRadius: 999,
            background:
              "radial-gradient(circle, rgba(232,163,61,0.14) 0%, rgba(232,163,61,0) 70%)",
          }}
        />

        {/* bulb rows */}
        <div style={{ display: "flex", gap: 24, marginBottom: 34 }}>
          {Array.from({ length: 13 }).map((_, i) => (
            <div
              key={i}
              style={{
                width: 9,
                height: 9,
                borderRadius: 999,
                background: "#e8a33d",
                display: "flex",
                boxShadow: "0 0 14px rgba(232,163,61,0.9)",
              }}
            />
          ))}
        </div>

        <div
          style={{
            display: "flex",
            fontSize: 148,
            fontWeight: 700,
            letterSpacing: 38,
            color: "#f2ede4",
            textShadow: "0 0 60px rgba(232,163,61,0.45)",
            marginLeft: 38,
          }}
        >
          MARQUEE
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 26,
            fontSize: 40,
            fontStyle: "italic",
            color: "#99917f",
          }}
        >
          Tonight&apos;s feature.
        </div>

        <div style={{ display: "flex", gap: 24, marginTop: 40 }}>
          {Array.from({ length: 13 }).map((_, i) => (
            <div
              key={i}
              style={{
                width: 9,
                height: 9,
                borderRadius: 999,
                background: "#e8a33d",
                display: "flex",
                boxShadow: "0 0 14px rgba(232,163,61,0.9)",
              }}
            />
          ))}
        </div>
      </div>
    ),
    size,
  );
}
