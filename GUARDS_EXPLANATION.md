# Understanding the Authentication Guards

In NestJS, **Guards** determine whether a request (or a WebSocket event) is allowed to proceed or if it should be blocked (e.g., throwing a `401 Unauthorized` error).

We have two separate guards in this project because regular HTTP requests and real-time WebSockets handle connections very differently.

---

## 1. The HTTP Guard: `jwt-auth.guard.ts`
**Location:** `src/common/guards/jwt-auth.guard.ts`

This guard protects all standard REST API routes (e.g., `GET /users`, `POST /friends/request`). 

### How it works:
1. **Powered by Passport:** It extends `AuthGuard('jwt')`. This means it automatically hooks into the Passport library (specifically the `jwt.strategy.ts` file we wrote). Passport does the heavy lifting of extracting the cookie, decrypting the JWT, and throwing errors if it is expired.
2. **The `@Public()` Exception:** We want this guard to protect *everything by default*. However, users need to access the Login and Sign-Up routes *before* they have a token. 
   - The guard uses the `Reflector` to check if the route has the `@Public()` decorator.
   - If it sees `@Public()`, it returns `true` immediately, letting the request through without checking for a token.
   - If not, it runs `super.canActivate(context)`, letting Passport verify the JWT.

```typescript
// The core logic of jwt-auth.guard.ts
const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
  context.getHandler(),
  context.getClass(),
]);
if (isPublic) return true; // Let them through if it's a public route!
return super.canActivate(context); // Otherwise, verify the token via Passport.
```

---

## 2. The WebSocket Guard: `ws-jwt.guard.ts`
**Location:** `src/common/guards/ws-jwt.guard.ts`

This guard protects our real-time Socket.IO gateway. 

### Why do we need a separate guard?
Passport is built exclusively for HTTP Requests (`req` and `res`). It literally does not understand WebSockets. When a user tries to send a message over a WebSocket, there is no standard HTTP `req` object for Passport to read. 

Because of this, we had to write `ws-jwt.guard.ts` to do all the validation manually.

### How it works:
1. **Extracting the Connection Details:** It grabs the underlying Socket object using `context.switchToWs().getClient()`.
2. **Finding the Token:** Because WebSockets don't send cookies automatically with every emitted event, it looks at the original **Handshake** that created the connection. It searches `client.handshake.headers.cookie` for the `accessToken`.
3. **Manual Verification:** It uses `this.jwtService.verify(token)` to ensure the token is authentic and hasn't expired.
4. **Binding the User:** If the token is valid, it attaches the decrypted user data directly to the active socket connection (`client.data.user = ...`). This allows the Gateway to instantly know who is sending the message.

```typescript
// The core logic of ws-jwt.guard.ts
const client: Socket = context.switchToWs().getClient();

// 1. Manually extract the cookie from the socket handshake
const token = this.extractCookie(client.handshake.headers.cookie ?? '', 'accessToken');
if (!token) throw new WsException('Unauthorized');

try {
  // 2. Manually verify the JWT token
  const payload = this.jwtService.verify(token, { secret: this.config.get('JWT_ACCESS_SECRET') });
  
  // 3. Attach the user to the socket!
  client.data.user = { userId: payload.sub, phoneNumber: payload.phoneNumber };
  return true;
} catch (err) {
  throw new WsException('Invalid or expired token');
}
```

### Summary
- **`jwt-auth.guard.ts`** is for standard HTTP APIs. It uses the heavy-duty Passport library to automatically handle cookies and tokens, while allowing public exceptions.
- **`ws-jwt.guard.ts`** is for the real-time Chat Gateway. It is a custom, manual script because Passport cannot read WebSocket handshakes.

---

## 3. Why exactly do we use `ws-jwt.guard.ts`?

If we didn't use `ws-jwt.guard.ts` on our Chat Gateway, our WebSocket server would be completely open to the public. Anyone could write a simple script to connect to `ws://localhost:3001/chat` and start sending fake messages.

Here is the exact breakdown of why this specific guard is mandatory for our real-time architecture:

### 1. Stopping Unauthorized Connections (The Bouncer)
WebSockets keep a persistent connection open. If a malicious user connects, they consume server memory. The guard acts as a bouncer: every single time a client tries to emit an event (like sending a message or marking a message as read), the guard intercepts it. If the token is missing or expired, it throws a `WsException('Unauthorized')` and drops the event immediately.

### 2. Identifying the User (Who is sending this?)
When you send an HTTP request, the browser sends cookies automatically. When you send a WebSocket event via Socket.IO, it **does not** act like standard HTTP. The backend receives a raw message payload like: `{"conversationId": "123", "content": "Hello"}`. 

Notice there is no `senderId` in that payload? 

If we trusted the client to send their own `senderId`, a hacker could easily say `"senderId": "ALICE_ID"` and send messages pretending to be Alice!

**The Guard solves this by:**
1. Ripping open the encrypted JWT token from the secure, un-fakable HTTP cookie that was sent during the initial handshake.
2. Finding the true `userId` locked inside that token.
3. Forcing that true `userId` onto the socket connection: `client.data.user = { userId: payload.sub }`.

Because of the guard, our `MessagesService` can safely trust `client.data.user.userId` instead of trusting the payload from the client.

### 3. NestJS Decorator Support (`@ConnectedSocket()`)
By attaching the user data to the `client` object inside the guard, we unlock the ability to use NestJS decorators cleanly in our Gateway. When the `ChatGateway` method is triggered, we can just ask for the verified client, knowing 100% that it is safe:

```typescript
@SubscribeMessage('message:send')
async handleSendMessage(
  @ConnectedSocket() client: AuthenticatedSocket, // <-- This is safe thanks to the guard!
  @MessageBody() dto: SendMessageDto,
) {
  // We force the senderId to be the one verified by the guard, preventing spoofing.
  await this.messagesService.create(client.data.user.userId, dto);
}
```
