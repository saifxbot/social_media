import type { Server as SocketIOServer } from 'socket.io';

declare global {
  // eslint-disable-next-line no-var
  var __io: SocketIOServer | undefined;
}

export function getIO(): SocketIOServer | null {
  return global.__io ?? null;
}

export function setIO(next: SocketIOServer): SocketIOServer {
  global.__io = next;
  return next;
}
