# Amanah Mobile Messaging & Real-Time Socket Integration Guide 📱💬

This document is the complete guide for mobile developers (iOS / Android / React Native / Flutter) to implement real-time messaging, conversations, typing indicators, and read receipts on the Amanah platform.

**Authentication:** Obtain a session JWT via [MOBILE_GOOGLE_AUTH.md](./MOBILE_GOOGLE_AUTH.md) (Google Sign-In) or `POST /api/auth/login` (email/password). Use that token for Socket.IO and REST calls below.

---

## 1. Quick Summary & Answers to Mobile Team

| Question / Item | Answer / Setting |
| :--- | :--- |
| **Is Socket.IO ready?** | **YES**, Socket.IO is fully integrated on the backend. |
| **Exact Base URL** | `https://amanah-dev.duckdns.org` *(Use standard `https://`, not `wss://.../api`)* |
| **Exact Socket.IO Path** | `/socket.io` *(Standard Socket.IO path, NOT `/api/socket.io`)* |
| **Nginx WebSocket Upgrade** | Enabled for `location /` and `location /socket.io/` via `Upgrade $http_upgrade; Connection "upgrade";` |
| **Does `POST /api/messages` emit `message:receive`?** | **YES.** Both Socket `message:send` and REST `POST /api/messages` broadcast `message:receive` in real time to the other participant. |
| **Cold-Start / Bootstrap** | Call `GET https://amanah-dev.duckdns.org/api/socket` once on app launch to ensure the server instance is initialized. |

---

## 2. Why Earlier Connection Attempts Failed

- `wss://amanah-dev.duckdns.org/api`:
  `/api` is not a Socket.IO endpoint. Socket.IO client libraries expect the base HTTP/HTTPS URL (`https://amanah-dev.duckdns.org`) with path `/socket.io`. The client automatically negotiates the WebSocket transport (`wss://`) under the hood.
- `/api/socket.io`: Returns 404 because Socket.IO listens at `/socket.io`, not under the `/api` prefix.
- `/api/socket`: This is a Next.js bootstrap endpoint. It now returns `{ "message": "Socket.io initialized" }` or `{ "message": "Socket.io already initialized" }`.

---

## 3. Connection & Authentication Handshake

Socket connections require the authenticated user's **NextAuth session JWT token**.

### Passing the Auth Token:
Pass the session token in the **`auth` handshake payload** (recommended) or in the **handshake headers**:

```javascript
import { io } from 'socket.io-client';

const socket = io('https://amanah-dev.duckdns.org', {
  path: '/socket.io',
  auth: {
    token: '<USER_NEXTAUTH_JWT_TOKEN>'
  },
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});
```

*Or via HTTP Headers:*
```javascript
extraHeaders: {
  Authorization: 'Bearer <USER_NEXTAUTH_JWT_TOKEN>'
}
```

If authentication fails, the server rejects the handshake with:
```
Error: "Authentication failed"
```

---

## 4. Lifecycle & Room Management

```mermaid
sequenceDiagram
    autonumber
    actor User as Mobile App
    participant Server as Socket.io Server (amanah-dev.duckdns.org)
    participant DB as PostgreSQL / Prisma
    
    User->>Server: HTTP GET /api/socket (Bootstrap)
    User->>Server: Connect with JWT token (io.connect)
    Server-->>User: Connected (Joined user personal room 'user:{userId}')
    
    Note over User,Server: Entering Chat Screen
    User->>Server: emit 'conversation:join' (conversationId)
    
    Note over User,Server: Sending & Receiving
    User->>Server: emit 'message:send' ({ conversationId, content })
    Server->>DB: Save message + MessageStatus
    Server-->>User: emit 'message:receive' (broadcast to conversation room)
    
    Note over User,Server: Exiting Chat Screen
    User->>Server: emit 'conversation:leave' (conversationId)
```

1. **Auto-Join User Room:** Upon successful connection, the server automatically joins the socket to `user:<userId>`.
2. **Join Conversation Room:** When entering a chat screen, emit `conversation:join` with the `conversationId`.
3. **Leave Conversation Room:** When exiting the chat screen, emit `conversation:leave` with the `conversationId`.

---

## 5. Socket.io Events Specification

### Client to Server (Emit)

| Event Name | Payload Type | Payload Example | Description |
| :--- | :--- | :--- | :--- |
| `conversation:join` | `string` | `"conv_123"` | Joins the conversation room for real-time messages |
| `conversation:leave` | `string` | `"conv_123"` | Leaves the conversation room |
| `message:send` | `object` | `{"conversationId": "conv_123", "content": "Assalamu Alaikum"}` | Sends a new message |
| `message:read` | `object` | `{"messageId": "msg_456", "conversationId": "conv_123"}` | Marks message as read |
| `typing:start` | `string` | `"conv_123"` | Signals that the current user started typing |
| `typing:stop` | `string` | `"conv_123"` | Signals that the current user stopped typing |

---

### Server to Client (Listen)

#### 1. Receive New Message (`message:receive`)
Broadcasted to all participants in `conversation:<conversationId>` when a message is sent (via Socket or REST).
```json
{
  "id": "msg_456",
  "conversationId": "conv_123",
  "content": "Assalamu Alaikum wa Rahmatullahi wa Barakatuh",
  "createdAt": "2026-09-09T08:30:00.000Z",
  "isRead": false,
  "sender": {
    "id": "usr_789",
    "name": "Ahmad",
    "username": "ahmad_k",
    "image": "https://..."
  }
}
```

#### 2. Message Read Receipt (`message:read`)
Fired when the recipient marks a message as read.
```json
{
  "messageId": "msg_456"
}
```

#### 3. Remote User Typing Status (`typing:start` & `typing:stop`)
```json
{
  "userId": "usr_789"
}
```

#### 4. Error Event (`error`)
```json
{
  "message": "Messaging is unavailable between these users"
}
```

---

## 6. Supporting REST API Endpoints

All REST requests must include: `Authorization: Bearer <USER_NEXTAUTH_JWT_TOKEN>`

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/conversations` | List all active conversations (includes unread count and latest message). |
| `POST` | `/api/conversations` | Create or fetch 1-on-1 thread: `{"participantId": "usr_789"}`. |
| `GET` | `/api/conversations/:id/messages?page=1` | Get paginated message history (50 messages per page). |
| `POST` | `/api/messages` | REST fallback to send message: `{"conversationId": "...", "content": "..."}`. *(Also emits `message:receive` via socket)* |
| `PATCH` | `/api/messages/:id/read` | REST fallback to mark message as read. |
| `PATCH` | `/api/conversations/:id/archive` | Archive a conversation. |

---

## 7. Complete Client Code Examples

### A. React Native / TypeScript

```typescript
import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const API_BASE_URL = 'https://amanah-dev.duckdns.org';

export function useChatSocket(authToken: string, conversationId?: string) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);

  useEffect(() => {
    // 1. Warm up Next.js socket route
    fetch(`${API_BASE_URL}/api/socket`).catch(() => {});

    // 2. Initialize Socket.io client
    const socket = io(API_BASE_URL, {
      path: '/socket.io',
      auth: { token: authToken },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      console.log('Socket connected:', socket.id);
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Socket disconnected');
      setIsConnected(false);
    });

    // 3. Listen for incoming messages
    socket.on('message:receive', (newMessage) => {
      setMessages((prev) => [...prev, newMessage]);
    });

    // 4. Listen for read receipts
    socket.on('message:read', ({ messageId }) => {
      setMessages((prev) =>
        prev.map((msg) => (msg.id === messageId ? { ...msg, isRead: true } : msg))
      );
    });

    // 5. Typing indicators
    socket.on('typing:start', ({ userId }) => {
      setTypingUsers((prev) => Array.from(new Set([...prev, userId])));
    });

    socket.on('typing:stop', ({ userId }) => {
      setTypingUsers((prev) => prev.filter((id) => id !== userId));
    });

    socket.on('error', (err) => {
      console.error('Socket error:', err);
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
    };
  }, [authToken]);

  // Join/leave active conversation room
  useEffect(() => {
    if (!socketRef.current || !conversationId) return;

    socketRef.current.emit('conversation:join', conversationId);

    return () => {
      socketRef.current?.emit('conversation:leave', conversationId);
    };
  }, [conversationId, isConnected]);

  const sendMessage = (content: string) => {
    if (!conversationId || !socketRef.current) return;
    socketRef.current.emit('message:send', { conversationId, content });
  };

  const sendTyping = (isTyping: boolean) => {
    if (!conversationId || !socketRef.current) return;
    socketRef.current.emit(isTyping ? 'typing:start' : 'typing:stop', conversationId);
  };

  const markAsRead = (messageId: string) => {
    if (!conversationId || !socketRef.current) return;
    socketRef.current.emit('message:read', { messageId, conversationId });
  };

  return { isConnected, messages, typingUsers, sendMessage, sendTyping, markAsRead };
}
```

---

### B. Flutter / Dart (`socket_io_client`)

```dart
import 'package:http/http.dart' as http;
import 'package:socket_io_client/socket_io_client.dart' as IO;

class ChatSocketService {
  static const String baseUrl = 'https://amanah-dev.duckdns.org';
  IO.Socket? socket;

  Future<void> connect(String jwtToken) async {
    // 1. Bootstrap Next.js socket handler
    try {
      await http.get(Uri.parse('$baseUrl/api/socket'));
    } catch (_) {}

    // 2. Initialize Socket.io
    socket = IO.io(
      baseUrl,
      IO.OptionBuilder()
          .setPath('/socket.io')
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': jwtToken})
          .enableAutoConnect()
          .enableReconnection()
          .build(),
    );

    socket?.onConnect((_) => print('Connected to socket server'));
    socket?.onDisconnect((_) => print('Disconnected from socket server'));

    // 3. Register message listener
    socket?.on('message:receive', (data) {
      print('New message received: $data');
    });

    socket?.on('message:read', (data) {
      print('Message read receipt: ${data['messageId']}');
    });
  }

  void joinConversation(String conversationId) {
    socket?.emit('conversation:join', conversationId);
  }

  void leaveConversation(String conversationId) {
    socket?.emit('conversation:leave', conversationId);
  }

  void sendMessage(String conversationId, String content) {
    socket?.emit('message:send', {
      'conversationId': conversationId,
      'content': content,
    });
  }

  void markAsRead(String messageId, String conversationId) {
    socket?.emit('message:read', {
      'messageId': messageId,
      'conversationId': conversationId,
    });
  }

  void dispose() {
    socket?.dispose();
  }
}
```
