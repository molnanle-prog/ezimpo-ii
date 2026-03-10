import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

/**
 * ErrorBoundary component to catch and display UI errors gracefully.
 */
export class ErrorBoundary extends Component<Props, State> {
  // Explicitly declare props to satisfy TS compiler in some environments
  declare props: Readonly<Props>;

  public state: State = {
    hasError: false,
    error: undefined
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-zinc-950 flex flex-col items-center justify-center text-zinc-300 p-8">
          <div className="bg-red-900/20 p-6 rounded-full border-4 border-red-500/30 mb-6">
            <AlertTriangle size={48} className="text-red-400" />
          </div>
          <h1 className="text-3xl font-black text-white mb-2">오류가 발생했습니다</h1>
          <p className="text-zinc-400 mb-8 max-w-md text-center">
            예기치 않은 오류로 인해 앱이 중단되었습니다. 페이지를 새로고침하여 다시 시도해 주세요.
          </p>
          <button
            onClick={this.handleReload}
            className="flex items-center space-x-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold transition-all active:scale-95 shadow-lg shadow-blue-900/30"
          >
            <RefreshCw size={18} />
            <span>페이지 새로고침</span>
          </button>
          {this.state.error && (
            <details className="mt-12 text-left max-w-xl w-full bg-zinc-900 rounded-lg border border-zinc-700 p-4">
              <summary className="cursor-pointer text-xs text-zinc-500 font-bold">오류 상세 정보 보기</summary>
              <pre className="mt-4 text-xs text-red-400 whitespace-pre-wrap overflow-auto max-h-40">
                {this.state.error.stack || this.state.error.toString()}
              </pre>
            </details>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}
