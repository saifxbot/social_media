import { NextApiRequest, NextApiResponse } from 'next';
import { Server as HTTPServer } from 'http';
import { Socket as NetSocket } from 'net';
import { Server as SocketIOServer } from 'socket.io';
import { initializeSocket } from '@/lib/websocket';

interface SocketServer extends NetSocket {
  server: HTTPServer & {
    io?: SocketIOServer;
  };
}

interface SocketResponse extends NextApiResponse {
  socket: SocketServer;
}

export const config = {
  api: {
    bodyParser: false,
  },
};

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const socketRes = res as unknown as SocketResponse;

    if (socketRes.socket?.server?.io) {
      return res.status(200).json({ message: 'Socket.io already initialized' });
    }

    if (!socketRes.socket?.server) {
      console.error('HTTP server instance not available on res.socket');
      return res.status(500).json({ error: 'HTTP server instance not available on socket' });
    }

    const httpServer = socketRes.socket.server;
    const io = initializeSocket(httpServer);
    socketRes.socket.server.io = io;

    return res.status(200).json({ message: 'Socket.io initialized' });
  } catch (error: any) {
    console.error('Failed to initialize Socket.io:', error);
    return res.status(500).json({ error: 'Failed to initialize Socket.io', details: error?.message });
  }
}
