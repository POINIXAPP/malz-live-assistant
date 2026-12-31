import React, { Component, useEffect, useState } from "react";
import { ChatOnlyPage } from "./pages/ChatOnlyPage";
import { EditorPage } from "./pages/EditorPage";
import { RenderPage } from "./pages/RenderPage";
import { resetAllStorage } from "./utils/storage";

class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Unexpected render error" };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: "100vh", background: "#090612", color: "#f3e8ff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
          <h2 style={{ margin: 0, color: "#fca5a5" }}>Terjadi Error Render</h2>
          <p style={{ margin: 0, fontSize: 13, color: "#c4b5fd" }}>{this.state.message}</p>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-primary" onClick={() => window.location.reload()}>Muat Ulang</button>
            <button className="btn btn-danger" onClick={() => { resetAllStorage(); window.location.reload(); }}>Reset Storage & Muat Ulang</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  let page = <EditorPage />;
  if (hash.startsWith("#/render")) page = <RenderPage />;
  else if (hash.startsWith("#/chat")) page = <ChatOnlyPage />;
  return <ErrorBoundary>{page}</ErrorBoundary>;
}
