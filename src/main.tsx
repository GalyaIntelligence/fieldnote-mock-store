import React from "react";
import ReactDOM from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import App from "./App";
import "./styles.css";

const url = import.meta.env.VITE_CONVEX_URL as string | undefined;
const root = ReactDOM.createRoot(document.getElementById("root")!);
if (!url) {
  root.render(<p style={{ padding: 24 }}>VITE_CONVEX_URL is not set. Run <code>npx convex dev</code> first.</p>);
} else {
  const convex = new ConvexReactClient(url);
  root.render(
    // No StrictMode: its dev-only double effects would double-record events and double-call ranking actions.
    <ConvexProvider client={convex}>
      <App />
    </ConvexProvider>,
  );
}
