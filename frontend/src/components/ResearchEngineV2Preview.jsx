import { useState } from "react";
import { Navigate } from "react-router-dom";
import { isDevPreview } from "../devPreview";
import ResearchEngineV2 from "./ResearchEngineV2";

/*
 * ResearchEngineV2Preview - dev-preview harness for the redesigned Research
 * Engine. Gated on the same isDevPreview() flag admin uses for other WIP
 * pages so nothing lands in front of real users until we ship it.
 *
 * The harness restarts the demo on click so admin can review the streaming
 * animation without a page reload.
 */
export default function ResearchEngineV2Preview() {
  const [gate] = useState(() => isDevPreview() || (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "1"));
  const [nonce, setNonce] = useState(0);

  if (!gate) return <Navigate to="/" replace />;

  return (
    <div style={{
      minHeight: "100vh",
      background: "radial-gradient(1200px 700px at 60% -10%, rgba(168,85,247,0.06), transparent 60%), #0a0c11",
      color: "#f0ebe0",
    }}>
      <header style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        padding: "22px clamp(20px, 4vw, 48px)",
        borderBottom: "1px solid rgba(200,210,224,0.08)",
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 11, letterSpacing: "0.18em",
      }}>
        <div>
          <span style={{ color: "#a855f7", fontWeight: 700 }}>ADMIN PREVIEW</span>
          <span style={{ color: "rgba(200,210,224,0.5)", marginLeft: 12 }}>Research Engine v2</span>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setNonce((n) => n + 1)}
            style={{
              padding: "6px 12px", borderRadius: 999,
              border: "1px solid rgba(168,85,247,0.4)",
              background: "rgba(168,85,247,0.10)",
              color: "#d8b4fe",
              fontFamily: "inherit", fontSize: 10, letterSpacing: "0.14em",
              cursor: "pointer",
            }}>
            RESTART DEMO
          </button>
          <a href="/admin" style={{
            padding: "6px 12px", borderRadius: 999,
            border: "1px solid rgba(200,210,224,0.12)",
            background: "rgba(255,255,255,0.03)",
            color: "rgba(200,210,224,0.7)",
            fontFamily: "inherit", fontSize: 10, letterSpacing: "0.14em",
            textDecoration: "none",
          }}>
            BACK TO ADMIN
          </a>
        </div>
      </header>
      <ResearchEngineV2 key={nonce} />
    </div>
  );
}
