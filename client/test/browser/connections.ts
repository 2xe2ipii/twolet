declare global {
  interface Window {
    webSockets: WebSocket[];
  }
}

/** Runs in the page before the game loads, so a test can cut its connection. */
export function recordConnections() {
  window.webSockets = [];
  const RealWebSocket = window.WebSocket;
  window.WebSocket = class extends RealWebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      window.webSockets.push(this);
    }
  };
}
