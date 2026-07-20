# Real-Time Chat Backend: Architecture & Flow Guide

This document breaks down the core architecture, design patterns, and directory structure of the NestJS chat application. It is designed to help you quickly understand how the entire system communicates, how features are organized, and how data moves securely from the client to the database.

---

## 1. High-Level Architecture Pattern

The application follows a **Domain-Driven Design (DDD)** inspired modular monolith approach. This means the codebase is separated by *Feature/Domain* rather than by technical layers.

Instead of having all controllers in one folder and all services in another, each feature (e.g., Users, Messages, Friends) is completely self-contained in its own `module` folder.

### Key Architectural Rules:
- **Controllers** handle HTTP routing and parameter validation only.
- **Services** house pure business logic and cross-module communication.
- **Repositories** handle TypeORM database queries (abstracting SQL from Services).
- **Gateways** handle real-time WebSocket events, acting identically to Controllers but over Socket.IO.

---

## 2. Directory Structure Breakdown

```text
src/
├── app.module.ts              # The Root Module. Wires all sub-modules together.
├── main.ts                    # Bootstrap file. Configures CORS, Cookies, global Pipes, Swagger.
│
├── config/                    # Environment variable configurations
│   ├── app.config.ts          # Server port, Node environment
│   ├── database.config.ts     # PostgreSQL connection URL
│   └── jwt.config.ts          # JWT Secrets loaded from .env
│
├── common/                    # Shared resources used across multiple modules
│   ├── decorators/            # Custom decorators like @CurrentUser() or @Public()
│   ├── enums/                 # Global enums (MessageType, GroupRole, etc.)
│   ├── filters/               # Exception filters (e.g., WsExceptionFilter for sockets)
│   ├── guards/                # Global Security guards (JwtAuthGuard, WsJwtGuard)
│   ├── interceptors/          # Response interceptors formatting `{ success, data, meta }`
│   ├── pipes/                 # Custom validation pipes
│   └── types/                 # TypeScript interfaces (Paginated, SocketAckResponse)
│
└── modules/                   # The Core Domain Modules (Features)
    ├── auth/                  # Login, Signup, Refresh Token rotation (Passport strategies)
    ├── users/                 # Profile management and user search
    ├── friends/               # Friend request lifecycle (Pending, Accepted, Rejected)
    ├── groups/                # Group creation and role management (Owner, Admin, Member)
    ├── conversations/         # The "Rooms" linking users together (Direct and Group)
    ├── messages/              # The actual chat text/media persistence (Cursor paginated)
    └── gateway/               # Real-Time Socket.IO entry point. Broadcasts events.
```

---

## 3. Core Data & Request Flows

### A. The Standard REST API Flow (HTTP)
When a client makes a standard HTTP request (e.g., `GET /users/me`), the request follows this strict lifecycle:

1. **Client Request:** The browser sends an HTTP request with an `HttpOnly` cookie containing the JWT.
2. **Global Guard (`JwtAuthGuard`):** Intercepts the request. Uses Passport to decode the cookie. If valid, attaches the user payload to `req.user`. If invalid, immediately throws `401 Unauthorized`.
3. **Controller (`UsersController`):** Receives the request. Extracts data using `@CurrentUser()` and `@Body()`.
4. **Service (`UsersService`):** Applies business rules (e.g., checking if the user exists or formatting the update).
5. **Repository (`UsersRepository`):** Executes the SQL query using TypeORM to fetch or mutate data.
6. **Global Interceptor (`ResponseInterceptor` & `ClassSerializerInterceptor`):**
   - Serializes the returned Entity, stripping out sensitive `@Exclude()` fields like `passwordHash`.
   - Wraps the clean data in the standard format: `{ success: true, data: {...}, timestamp: "..." }`.

### B. The Real-Time WebSocket Flow (Socket.IO)
WebSockets operate on an active, persistent connection rather than one-off requests.

**1. Connection Phase:**
- Client attempts to connect to `ws://localhost:3001/chat`.
- `ChatGateway.handleConnection()` executes. It manually reads the HTTP Cookie sent during the handshake, decrypts the JWT, and binds the `user` data directly to the active socket instance (`client.data.user`).
- The user is placed into socket "Rooms" corresponding to their User ID and any `conversationIds` they belong to.

**2. Message Broadcasting Phase:**
- Client emits an event: `socket.emit("message:send", payload)`.
- **WsJwtGuard:** Verifies the connection is still authorized.
- **ChatGateway (`handleSendMessage`):** Receives the payload and passes it to `MessagesService.create()`.
- **MessagesService:** Verifies the user actually belongs to that conversation, then saves the message to PostgreSQL.
- **Broadcasting:** The Gateway invokes `server.to("conversation:123").emit("message:new", plainMessage)`. This instantly pushes the new message to everyone actively looking at that chat room.
- **Ack Response:** The Gateway returns the saved message back to the sender via a Socket Acknowledgment callback.

---

## 4. Key Design Patterns Implemented

### Security & Token Rotation
We use **HttpOnly Cookies** instead of localStorage for JWTs. This prevents XSS (Cross-Site Scripting) attacks.
- **Access Token:** Short-lived (15 minutes). Used for everyday requests.
- **Refresh Token:** Long-lived (30 days). Saved in the database as a bcrypt hash. When the access token expires, the client hits `POST /auth/refresh` with the refresh token to silently obtain a new access token without making the user log in again.

### Cursor-Based Pagination vs Offset Pagination
- **Conversations (Sidebar):** Uses *Offset Pagination* (`page=1`, `limit=20`) because the list of chats moves slowly.
- **Messages (Chat History):** Uses *Cursor Pagination* (loading older messages using the ID of the oldest message currently on screen). This prevents the "duplicate message" glitch that happens in offset pagination if new messages arrive while the user is scrolling up.

### Stripping Sensitive Data (Serialization)
To prevent accidentally leaking passwords or tokens to clients, we use `class-transformer` decorators directly on TypeORM entities:
```typescript
@Column()
@Exclude() // Automatically deleted from JSON responses!
passwordHash: string;
```
When sending data over HTTP, the `ClassSerializerInterceptor` strips these fields globally.
When sending data over WebSockets (which bypasses HTTP interceptors), we manually apply `instanceToPlain(message)` before emitting.

### Circular Reference Prevention
In SQL databases, relations often point back to each other (e.g., A Message has a Sender, and a Sender has many Messages). This creates infinite loops during JSON stringification (`Maximum call stack size exceeded`).
We solved this by ensuring that "upwards" relations (like a Message's pointer back to its Conversation) are strictly marked with `@Exclude()` so the JSON serializer safely stops traversing the tree.
