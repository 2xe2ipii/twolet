import io, { Socket } from "socket.io-client";

// Online, the server that sent this page is also the game server. Only
// `npm run dev` runs the two apart.
const SERVER_URL = import.meta.env.DEV ? "http://localhost:3001" : "/";

// Create a single shared instance
export const socket: Socket = io(SERVER_URL);
