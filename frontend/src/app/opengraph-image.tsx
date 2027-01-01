import { ImageResponse } from "next/og";

export const alt =
  "MarketPulse — Audited US & HKEX AI Research & Risk Intelligence";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

const PROOF_PILLS = [
  {
    label: "UNIVERSE & HORIZON",
    value: "60 Stocks · 5Y (2022–2026)",
  },
  {
    label: "FULL-CYCLE CONSISTENCY",
    value: "1,538 Real Evals · 5/5 Yrs Positive",
  },
  {
    label: "CONTAMINATION AUDIT",
    value: "0 Memorization (p=1.0)",
  },
  {
    label: "GROUNDING & QUALITY",
    value: "0 Real Hallucinations · 10,023 Tests",
  },
] as const;

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0E1116",
          color: "#F6F3EC",
          padding: "52px 60px 44px 60px",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
          borderTop: "6px solid #D4AF37",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "10px",
                backgroundColor: "#171D26",
                border: "2px solid #D4AF37",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#E8C84A",
                fontSize: "20px",
                fontWeight: 800,
                letterSpacing: "-0.02em",
              }}
            >
              MP
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
              }}
            >
              <div
                style={{
                  fontSize: "28px",
                  fontWeight: 800,
                  color: "#F6F3EC",
                  letterSpacing: "-0.02em",
                  lineHeight: 1.1,
                }}
              >
                MarketPulse
              </div>
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#D4AF37",
                  letterSpacing: "0.14em",
                  marginTop: "4px",
                }}
              >
                US &amp; HKEX MULTI-AGENT RESEARCH DESK
              </div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "8px 16px",
              borderRadius: "999px",
              backgroundColor: "#1B1912",
              border: "1px solid #8A6D1D",
              color: "#E8C84A",
              fontSize: "14px",
              fontWeight: 700,
              letterSpacing: "0.08em",
            }}
          >
            AUDITED 20D RISK OVERLAY
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "24px",
            marginTop: "16px",
          }}
        >
          <div
            style={{
              fontSize: "52px",
              fontWeight: 800,
              lineHeight: 1.1,
              letterSpacing: "-0.03em",
              color: "#F6F3EC",
              maxWidth: "1020px",
            }}
          >
            Audited US &amp; HKEX AI Research &amp; Risk Intelligence
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "row",
              flexWrap: "wrap",
              gap: "16px",
              width: "100%",
            }}
          >
            {PROOF_PILLS.map((pill) => (
              <div
                key={pill.value}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  width: "530px",
                  padding: "16px 20px",
                  borderRadius: "14px",
                  backgroundColor: "#151B24",
                  border: "1px solid #283344",
                }}
              >
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    letterSpacing: "0.12em",
                    color: "#C9A84C",
                  }}
                >
                  {pill.label}
                </div>
                <div
                  style={{
                    fontSize: "22px",
                    fontWeight: 700,
                    color: "#F6F3EC",
                    marginTop: "6px",
                    letterSpacing: "-0.01em",
                  }}
                >
                  {pill.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid #232D3D",
            paddingTop: "18px",
            width: "100%",
          }}
        >
          <div
            style={{
              fontSize: "16px",
              fontWeight: 500,
              color: "#9AA6B8",
            }}
          >
            Research &amp; Risk Intelligence · Not Investment Advice
          </div>
          <div
            style={{
              fontSize: "15px",
              fontWeight: 700,
              color: "#D4AF37",
              letterSpacing: "0.04em",
            }}
          >
            marketpulse.finance
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
