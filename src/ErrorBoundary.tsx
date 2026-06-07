import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
    this.setState({ error, errorInfo });
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "40px", color: "white", fontFamily: "sans-serif", background: "#111", minHeight: "100vh" }}>
          <h1 style={{ color: "#ff4444", borderBottom: "1px solid #333", paddingBottom: "10px" }}>Something went wrong.</h1>
          <p style={{ fontSize: "18px", marginTop: "20px" }}>{this.state.error && this.state.error.toString()}</p>
          <pre style={{ background: "#222", padding: "20px", borderRadius: "8px", overflow: "auto", fontSize: "14px", marginTop: "20px", border: "1px solid #444", whiteSpace: "pre-wrap" }}>
            {this.state.errorInfo && this.state.errorInfo.componentStack}
          </pre>
          <button 
            onClick={() => { localStorage.clear(); window.location.reload(); }}
            style={{ marginTop: "30px", padding: "10px 20px", background: "#00f0ff", color: "black", border: "none", borderRadius: "5px", cursor: "pointer", fontWeight: "bold" }}
          >
            Clear Data and Reload
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
