import { ImageResponse } from "next/og";
export const alt = "ClientFlow: one project, two sides", size = { width: 1200, height: 630 }, contentType = "image/png";
export default function OgImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0e2a23", color: "white", padding: 80 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 24, fontSize: 44 }}><svg width="72" height="72" viewBox="0 0 32 32" fill="none" strokeWidth="4.5" strokeLinecap="round"><path d="M4 9c9 0 9 7 15 7h9" stroke="white" /><path d="M4 23c5.500 0 7.500-2.600 9.600-4.700" stroke="#f0b13c" /></svg>ClientFlow</div>
      <div style={{ display: "flex", flexDirection: "column" }}><div style={{ fontSize: 98, letterSpacing: -4, lineHeight: 1 }}>One project, two sides</div><div style={{ fontSize: 36, marginTop: 32, color: "#b9cbc4" }}>Your team runs it. Your client follows, approves and pays.</div></div>
    </div>, size);
}
