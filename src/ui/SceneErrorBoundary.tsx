import { Component, type ErrorInfo, type ReactNode } from "react";
import { log } from "../lib/log";
import { MaterialPreview2D } from "./MaterialPreview2D";

type Props = {
  children: ReactNode;
};

type State = {
  error: Error | null;
};

/**
 * Error boundary wrapping the lazy 3D Scene so WebGL or model-loading failures
 * degrade cleanly to an interactive 2D material preview instead of a blank screen.
 */
export class SceneErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    log.error("3D Scene crashed", error, info.componentStack);
  }

  private readonly handleRetry = (): void => {
    this.setState({ error: null });
  };

  override render() {
    if (this.state.error) {
      return (
        <MaterialPreview2D
          title="3D View Unavailable"
          message={
            this.state.error.message ||
            "An unexpected rendering error occurred. You can still browse material finishes below."
          }
          onRetry={this.handleRetry}
        />
      );
    }
    return this.props.children;
  }
}
