# NestJS Backend Architecture & Patterns Guide

This document provides a comprehensive technical guide to the NestJS backend architecture for a real-time chat application (Signal/Zalo/WhatsApp-like). It is designed as a companion to the frontend architecture guide, detailing the patterns, conventions, and structure required to build a scalable, production-ready messaging backend.

## Table of Contents

1. [Technologies](#technologies)
2. [Architecture Overview](#architecture-overview)
3. [Project Structure](#project-structure)
4. [Database Schema](#database-schema)
5. [Authentication Architecture](#authentication-architecture)
6. [Real-time (WebSocket/Socket.IO) Architecture](#real-time-websocketsocketio-architecture)
7. [Core Modules](#core-modules)
8. [Core Patterns](#core-patterns)
9. [Conventions](#conventions)

---

## Technologies

The foundational stack consists of:

- **Framework**: NestJS with TypeScript (strict mode)
- **Database**: PostgreSQL (primary)
- **ORM**: TypeORM
- **Real-time**: Socket.IO (via `@nestjs/websockets`)
- **Authentication**: JWT (access + refresh tokens via HttpOnly cookies)
- **Validation**: `class-validator` & `class-transformer`
- **API Docs**: Swagger (`@nestjs/swagger`)
---

## Architecture Overview

The backend follows a **modular, domain-driven** architecture. Each feature lives in its own NestJS module. Communication between layers is strictly top-down.

### Request Flow (REST)

```
Client HTTP Request
      │
      ▼
  [ Guard ]            ← JWT / Role / WS Auth Guard
      │
      ▼
  [ Controller ]       ← Route handler, DTO validation via Pipe
      │
      ▼
  [ Service ]          ← Business logic, orchestrates repositories & gateways
      │
      ▼
  [ Repository ]       ← TypeORM data access layer
      │
      ▼
  [ PostgreSQL ]
```

### Real-time Flow (WebSocket)

```
Client WS Event
      │
      ▼
  [ WsGuard ]          ← Validates JWT from handshake
      │
      ▼
  [ Gateway ]          ← @SubscribeMessage() handlers (entry point)
      │
      ▼
  [ Service ]          ← Shared business logic (same as REST)
      │
      ▼
  [ Repository ]       ← Database writes
      │
      ▼
  Connected Clients
```

---

## Project Structure

```
src/
├── main.ts                         # App bootstrap, CORS, Swagger, cookie-parser
├── app.module.ts                   # Root module
│
├── config/                         # Configuration (env, db, jwt)
│   ├── app.config.ts
│   ├── database.config.ts
│   ├── jwt.config.ts
│   
│
├── common/                         # Shared utilities (all modules can import)
│   ├── decorators/
│   │   ├── current-user.decorator.ts   # @CurrentUser() param decorator
│   │   └── public.decorator.ts         # @Public() to skip JWT guard
│   ├── filters/
│   │   └── ws-exception.filter.ts      # Formats WS errors consistently
│   ├── guards/
│   │   ├── jwt-auth.guard.ts
│   │   ├── ws-jwt.guard.ts             # WS-specific JWT guard
│   │   └── roles.guard.ts
│   ├── interceptors/
│   │   └── response.interceptor.ts     # Wraps REST responses in { data, meta }
│   ├── pipes/
│   │   └── validation.pipe.ts
│   └── types/
│       ├── pagination.types.ts         # Paginated<T>, PaginationMeta
│       └── socket-ack.types.ts         # SocketAckResponse<T>
│
├── database/
│   ├── migrations/                 # TypeORM migration files
│   └── seeds/                      # Dev/test seed data
│
├── modules/
│   ├── auth/
│   │   ├── auth.module.ts
│   │   ├── auth.controller.ts      # POST /auth/sign-up, /auth/sign-in, /auth/refresh, /auth/sign-out
│   │   ├── auth.service.ts
│   │   ├── strategies/
│   │   │   ├── jwt.strategy.ts
│   │   │   └── jwt-refresh.strategy.ts
│   │   └── dto/
│   │       ├── sign-up.dto.ts
│   │       └── sign-in.dto.ts
│   │
│   ├── users/
│   │   ├── users.module.ts
│   │   ├── users.controller.ts     # GET /users/me, GET /users/search?phone=
│   │   ├── users.service.ts
│   │   ├── users.repository.ts
│   │   └── dto/
│   │       └── update-profile.dto.ts
│   │
│   ├── friends/
│   │   ├── friends.module.ts
│   │   ├── friends.controller.ts   # POST /friends/request, PATCH /friends/accept, GET /friends
│   │   ├── friends.service.ts
│   │   └── friends.repository.ts
│   │
│   ├── conversations/
│   │   ├── conversations.module.ts
│   │   ├── conversations.controller.ts  # GET /conversations (sidebar list)
│   │   ├── conversations.service.ts
│   │   └── conversations.repository.ts
│   │
│   ├── groups/
│   │   ├── groups.module.ts
│   │   ├── groups.controller.ts    # POST /groups, GET /groups/:id, PATCH /groups/:id/members
│   │   ├── groups.service.ts
│   │   └── groups.repository.ts
│   │
│   ├── messages/
│   │   ├── messages.module.ts
│   │   ├── messages.controller.ts  # GET /messages (paginated history)
│   │   ├── messages.service.ts
│   │   ├── messages.repository.ts
│   │   └── dto/
│   │       └── send-message.dto.ts
│   │
│   └── gateway/                    # Socket.IO gateway (real-time hub)
│       ├── gateway.module.ts
│       ├── chat.gateway.ts         # All @SubscribeMessage() handlers
│       └── gateway.service.ts      # Presence, room management
│
```

---

## Database Schema

### Entity Relationship Overview

```
users
  │
  ├──< friend_requests (sender_id, receiver_id, status)
  │
  ├──< conversation_participants >──< conversations
  │                                       │
  │                                       └──< messages (sender_id, conversation_id)
  │
  └──< group_members >──< groups
```

### Core Entities

#### `users`
```typescript
@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 20 })
  phoneNumber: string;           // Primary identifier (e.g. "+84901234567")

  @Column()
  passwordHash: string;

  @Column({ nullable: true })
  displayName: string;

  @Column({ nullable: true })
  avatarUrl: string;

  @Column({ default: false })
  isOnline: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastSeenAt: Date;

  @Column({ nullable: true })
  refreshTokenHash: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

#### `friend_requests`
```typescript
@Entity('friend_requests')
export class FriendRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => UserEntity)
  sender: UserEntity;

  @ManyToOne(() => UserEntity)
  receiver: UserEntity;

  @Column({ type: 'enum', enum: FriendRequestStatus, default: FriendRequestStatus.PENDING })
  status: FriendRequestStatus;   // PENDING | ACCEPTED | REJECTED | BLOCKED

  @CreateDateColumn()
  createdAt: Date;
}
```

#### `conversations`
```typescript
@Entity('conversations')
export class ConversationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: ConversationType })
  type: ConversationType;        // DIRECT | GROUP

  @Column({ nullable: true })
  groupId: string;               // Populated only for GROUP type

  @ManyToOne(() => MessageEntity, { nullable: true })
  lastMessage: MessageEntity;    // Drives the sidebar list ordering

  @OneToMany(() => ConversationParticipantEntity, (p) => p.conversation)
  participants: ConversationParticipantEntity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

#### `conversation_participants`
```typescript
@Entity('conversation_participants')
export class ConversationParticipantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => UserEntity)
  user: UserEntity;

  @ManyToOne(() => ConversationEntity)
  conversation: ConversationEntity;

  @Column({ type: 'timestamp', nullable: true })
  lastReadAt: Date;              // Used to compute unread message counts

  @Column({ default: false })
  isMuted: boolean;

  @CreateDateColumn()
  joinedAt: Date;
}
```

#### `groups`
```typescript
@Entity('groups')
export class GroupEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  avatarUrl: string;

  @ManyToOne(() => UserEntity)
  createdBy: UserEntity;

  @OneToMany(() => GroupMemberEntity, (m) => m.group)
  members: GroupMemberEntity[];

  @CreateDateColumn()
  createdAt: Date;
}
```

#### `group_members`
```typescript
@Entity('group_members')
export class GroupMemberEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => GroupEntity)
  group: GroupEntity;

  @ManyToOne(() => UserEntity)
  user: UserEntity;

  @Column({ type: 'enum', enum: GroupRole, default: GroupRole.MEMBER })
  role: GroupRole;               // OWNER | ADMIN | MEMBER

  @CreateDateColumn()
  joinedAt: Date;
}
```

#### `messages`
```typescript
@Entity('messages')
export class MessageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => ConversationEntity)
  conversation: ConversationEntity;

  @ManyToOne(() => UserEntity)
  sender: UserEntity;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  type: MessageType;             // TEXT | IMAGE | VIDEO | FILE | SYSTEM

  @Column({ type: 'text', nullable: true })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>; // { url, fileName, size, mimeType } for media

  @ManyToOne(() => MessageEntity, { nullable: true })
  replyTo: MessageEntity;        // Quoted/replied message reference

  @Column({ default: false })
  isDeleted: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
```

---

## Authentication Architecture

Authentication uses short-lived JWT access tokens and long-lived refresh tokens, stored in HttpOnly cookies. Phone number is the sole identity.

### 1. Sign-Up & Sign-In Flow

```typescript
// auth.service.ts
@Injectable()
export class AuthService {
  async signUp(dto: SignUpDto): Promise<void> {
    const existing = await this.usersService.findByPhone(dto.phoneNumber);
    if (existing) throw new ConflictException('Phone number already registered');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    await this.usersService.create({ ...dto, passwordHash });
  }

  async signIn(dto: SignInDto, res: Response): Promise<void> {
    const user = await this.usersService.findByPhone(dto.phoneNumber);
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const tokens = await this.generateTokens(user.id, user.phoneNumber);
    await this.storeRefreshToken(user.id, tokens.refreshToken);
    this.attachCookies(res, tokens);
  }

  private generateTokens(userId: string, phoneNumber: string) {
    const accessToken = this.jwtService.sign(
      { sub: userId, phoneNumber },
      { secret: this.config.get('JWT_ACCESS_SECRET'), expiresIn: '15m' }
    );
    const refreshToken = this.jwtService.sign(
      { sub: userId },
      { secret: this.config.get('JWT_REFRESH_SECRET'), expiresIn: '30d' }
    );
    return { accessToken, refreshToken };
  }

  private attachCookies(res: Response, tokens: Tokens) {
    res.cookie('accessToken', tokens.accessToken, {
      httpOnly: true, secure: true, sameSite: 'strict', maxAge: 15 * 60 * 1000
    });
    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true, secure: true, sameSite: 'strict',
      path: '/auth/refresh',       // Refresh token cookie only sent to /auth/refresh
      maxAge: 30 * 24 * 60 * 60 * 1000
    });
  }
}
```

### 2. JWT Strategy

```typescript
// strategies/jwt.strategy.ts
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (req: Request) => req?.cookies?.['accessToken'] ?? null,
      ]),
      secretOrKey: config.get('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<JwtUser> {
    return { userId: payload.sub, phoneNumber: payload.phoneNumber };
  }
}
```

### 3. Global JWT Guard

```typescript
// guards/jwt-auth.guard.ts
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    // Skip guard for routes decorated with @Public()
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }
}

// Register globally in app.module.ts
providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }]
```

### 4. Token Rotation on Refresh

```typescript
async refresh(refreshToken: string, res: Response): Promise<void> {
  const payload = this.jwtService.verify(refreshToken, {
    secret: this.config.get('JWT_REFRESH_SECRET'),
  });
  const user = await this.usersService.findById(payload.sub);
  if (!user?.refreshTokenHash) throw new ForbiddenException();

  const isValid = await bcrypt.compare(refreshToken, user.refreshTokenHash);
  if (!isValid) throw new ForbiddenException('Refresh token reuse detected');

  // Rotate: issue new pair, invalidate old refresh token
  const tokens = await this.generateTokens(user.id, user.phoneNumber);
  await this.storeRefreshToken(user.id, tokens.refreshToken);
  this.attachCookies(res, tokens);
}
```

---

## Real-time (WebSocket/Socket.IO) Architecture

### 1. Chat Gateway

The gateway is the single entry point for all real-time events. It delegates all business logic to services — it is not a fat class.

```typescript
// gateway/chat.gateway.ts
@WebSocketGateway({
  cors: { origin: process.env.CLIENT_URL, credentials: true },
  transports: ['websocket'],
  namespace: '/chat',
})
@UseGuards(WsJwtGuard)
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly messagesService: MessagesService,
    private readonly gatewayService: GatewayService,
   
  ) {}

  async handleConnection(client: AuthenticatedSocket) {
    const user = client.data.user;    // Populated by WsJwtGuard
    await this.gatewayService.handleConnect(client, this.server);
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    await this.gatewayService.handleDisconnect(client, this.server);
  }

  // ─── Direct & Group Messaging ────────────────────────────────────────────

  @SubscribeMessage('message:send')
  async handleSendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() dto: SendMessageDto,
  ): Promise<SocketAckResponse<MessageEntity>> {
    try {
      const message = await this.messagesService.create(client.data.user.userId, dto);
      // Broadcast to all participants in the conversation room
      this.server.to(`conversation:${dto.conversationId}`).emit('message:new', message);
      return { success: true, data: message };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  @SubscribeMessage('message:read')
  async handleMarkRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() dto: MarkReadDto,
  ): Promise<void> {
    await this.messagesService.markRead(client.data.user.userId, dto.conversationId);
    // Notify sender their message was read
    this.server.to(`conversation:${dto.conversationId}`).emit('message:read_receipt', {
      conversationId: dto.conversationId,
      readBy: client.data.user.userId,
      readAt: new Date(),
    });
  }

  @SubscribeMessage('typing:start')
  async handleTypingStart(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() dto: TypingDto,
  ): Promise<void> {
    client.to(`conversation:${dto.conversationId}`).emit('typing:update', {
      userId: client.data.user.userId,
      conversationId: dto.conversationId,
      isTyping: true,
    });
  }

  @SubscribeMessage('typing:stop')
  async handleTypingStop(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() dto: TypingDto,
  ): Promise<void> {
    client.to(`conversation:${dto.conversationId}`).emit('typing:update', {
      userId: client.data.user.userId,
      conversationId: dto.conversationId,
      isTyping: false,
    });
  }
}
```

### 2. WebSocket JWT Guard

```typescript
// guards/ws-jwt.guard.ts
@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService, private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const client: Socket = context.switchToWs().getClient();

    // Token passed in handshake auth or as cookie
    const token =
      client.handshake.auth?.token ||
      this.extractCookie(client.handshake.headers.cookie, 'accessToken');

    if (!token) throw new WsException('Unauthorized');

    try {
      const payload = this.jwtService.verify(token, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
      });
      // Attach user to socket data for downstream use
      (client as AuthenticatedSocket).data.user = {
        userId: payload.sub,
        phoneNumber: payload.phoneNumber,
      };
      return true;
    } catch {
      throw new WsException('Invalid or expired token');
    }
  }

  private extractCookie(cookieHeader: string, name: string): string | null {
    const match = cookieHeader?.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  }
}
```

### 3. Gateway Service (Presence & Rooms)

```typescript
// gateway/gateway.service.ts
@Injectable()
export class GatewayService {
  constructor(
    private readonly usersService: UsersService,
    private readonly conversationsService: ConversationsService,
    
  ) {}

  async handleConnect(client: AuthenticatedSocket, server: Server): Promise<void> {
    const { userId } = client.data.user;

    // Join all conversation rooms this user belongs to
    const conversations = await this.conversationsService.findAllForUser(userId);
    conversations.forEach((c) => client.join(`conversation:${c.id}`));

    // Also join a personal room for direct notifications (friend requests, etc.)
    client.join(`user:${userId}`);

   
   
    await this.usersService.setOnlineStatus(userId, true);

    // Broadcast online status to all friends
    const friendIds = await this.usersService.getFriendIds(userId);
    friendIds.forEach((friendId) => {
      server.to(`user:${friendId}`).emit('presence:update', { userId, isOnline: true });
    });
  }

  async handleDisconnect(client: AuthenticatedSocket, server: Server): Promise<void> {
    const { userId } = client.data.user;
    const lastSeenAt = new Date();

    
    await this.usersService.setOnlineStatus(userId, false, lastSeenAt);

    const friendIds = await this.usersService.getFriendIds(userId);
    friendIds.forEach((friendId) => {
      server.to(`user:${friendId}`).emit('presence:update', { userId, isOnline: false, lastSeenAt });
    });
  }
}
```

### 4. Socket Events Reference

| Direction | Event | Payload | Description |
|---|---|---|---|
| Client → Server | `message:send` | `{ conversationId, content, type, replyToId? }` | Send a message |
| Client → Server | `message:read` | `{ conversationId }` | Mark conversation as read |
| Client → Server | `typing:start` | `{ conversationId }` | User started typing |
| Client → Server | `typing:stop` | `{ conversationId }` | User stopped typing |
| Server → Client | `message:new` | `MessageEntity` | New message arrived |
| Server → Client | `message:read_receipt` | `{ conversationId, readBy, readAt }` | Someone read the message |
| Server → Client | `typing:update` | `{ userId, conversationId, isTyping }` | Typing indicator update |
| Server → Client | `presence:update` | `{ userId, isOnline, lastSeenAt? }` | Friend online/offline change |
| Server → Client | `friend_request:new` | `FriendRequestEntity` | Incoming friend request |
| Server → Client | `conversation:new` | `ConversationEntity` | Added to a new group/DM |

---

## Core Modules

### Auth Module — `POST /auth/*`

| Endpoint | Method | Guard | Description |
|---|---|---|---|
| `/auth/sign-up` | POST | Public | Register with phone + password |
| `/auth/sign-in` | POST | Public | Login, receive HttpOnly cookies |
| `/auth/refresh` | POST | Public | Rotate refresh token |
| `/auth/sign-out` | POST | JWT | Clear cookies, invalidate refresh token |

### Users Module — `GET /users/*`

| Endpoint | Method | Description |
|---|---|---|
| `/users/me` | GET | Get current user profile |
| `/users/me` | PATCH | Update display name, avatar |
| `/users/search` | GET | Search user by phone number (for adding friends) |

### Friends Module — `POST /friends/*`

| Endpoint | Method | Description |
|---|---|---|
| `/friends/request` | POST | Send friend request by phone number |
| `/friends/request/:id/accept` | PATCH | Accept a pending friend request |
| `/friends/request/:id/reject` | PATCH | Reject a pending friend request |
| `/friends` | GET | List accepted friends |
| `/friends/requests/incoming` | GET | List pending incoming requests |

### Conversations Module — `GET /conversations/*` (Sidebar)

| Endpoint | Method | Description |
|---|---|---|
| `/conversations` | GET | Paginated list of all conversations, ordered by latest message — drives the sidebar |
| `/conversations/:id` | GET | Single conversation detail with participants |

```typescript
// conversations.service.ts — sidebar query logic
async findAllForUser(userId: string, page: number, limit: number): Promise<Paginated<ConversationEntity>> {
  return this.conversationsRepository.findAllForUser(userId, { page, limit });
}

// conversations.repository.ts
async findAllForUser(userId: string, pagination: PaginationQuery) {
  return this.dataSource
    .getRepository(ConversationEntity)
    .createQueryBuilder('c')
    .innerJoin('c.participants', 'p', 'p.userId = :userId', { userId })
    .leftJoinAndSelect('c.lastMessage', 'lm')
    .leftJoinAndSelect('lm.sender', 'lms')
    .leftJoinAndSelect('c.participants', 'allP')
    .leftJoinAndSelect('allP.user', 'pu')
    .leftJoinAndSelect('c.group', 'g')
    .orderBy('c.updatedAt', 'DESC')
    .skip((pagination.page - 1) * pagination.limit)
    .take(pagination.limit)
    .getManyAndCount();
}
```

### Messages Module — `GET /messages/*`

| Endpoint | Method | Description |
|---|---|---|
| `/messages` | GET | Paginated message history (cursor-based) for a conversation |

```typescript
// Cursor-based pagination for messages (better UX than offset for chat)
async findByConversation(conversationId: string, cursor?: string, limit = 30) {
  const qb = this.dataSource
    .getRepository(MessageEntity)
    .createQueryBuilder('m')
    .where('m.conversationId = :conversationId', { conversationId })
    .leftJoinAndSelect('m.sender', 's')
    .leftJoinAndSelect('m.replyTo', 'r')
    .orderBy('m.createdAt', 'DESC')
    .take(limit);

  if (cursor) {
    qb.andWhere('m.createdAt < :cursor', { cursor: new Date(cursor) });
  }

  return qb.getMany();
}
```

### Groups Module — `POST /groups/*`

| Endpoint | Method | Description |
|---|---|---|
| `/groups` | POST | Create group — provide list of phone numbers |
| `/groups/:id` | GET | Get group info and member list |
| `/groups/:id/members` | POST | Add member (OWNER/ADMIN only) |
| `/groups/:id/members/:userId` | DELETE | Remove member (OWNER/ADMIN only) |

```typescript
// groups.service.ts
async create(creatorId: string, dto: CreateGroupDto): Promise<GroupEntity> {
  // 1. Create group entity
  const group = await this.groupsRepository.create({ name: dto.name, createdById: creatorId });

  // 2. Resolve phone numbers to user IDs
  const memberIds = await this.usersService.findIdsByPhones(dto.phoneNumbers);

  // 3. Add creator as OWNER and members
  await this.groupsRepository.addMembers(group.id, [
    { userId: creatorId, role: GroupRole.OWNER },
    ...memberIds.map((id) => ({ userId: id, role: GroupRole.MEMBER })),
  ]);

  // 4. Create a GROUP-type conversation for this group
  const conversation = await this.conversationsService.createGroupConversation(group.id, [
    creatorId,
    ...memberIds,
  ]);

  // 5. Notify all added members via WebSocket
  memberIds.forEach((memberId) => {
    this.server.to(`user:${memberId}`).emit('conversation:new', conversation);
  });

  return group;
}
```

---

## Core Patterns

### 1. Standard Response Envelope

All REST responses are wrapped by a global interceptor:

```typescript
// common/interceptors/response.interceptor.ts
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((data) => ({
        success: true,
        data: data?.items ?? data,
        meta: data?.meta ?? null,    // Pagination meta when applicable
        timestamp: new Date().toISOString(),
      })),
    );
  }
}
```

```json
// Paginated response example: GET /conversations
{
  "success": true,
  "data": [ /* ConversationEntity[] */ ],
  "meta": { "page": 1, "limit": 20, "total": 84, "totalPages": 5 },
  "timestamp": "2025-06-01T10:00:00.000Z"
}
```

### 2. Socket ACK Pattern

All client-to-server events return an ACK so the client can confirm delivery:

```typescript
// common/types/socket-ack.types.ts
export interface SocketAckResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}
```

Every `@SubscribeMessage` handler returns `Promise<SocketAckResponse<T>>`. The client awaits this to do optimistic UI updates (matching the frontend `emitWithAck` pattern).

### 3. DTO Validation

Every controller input is a class decorated with `class-validator`:

```typescript
// messages/dto/send-message.dto.ts
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class SendMessageDto {
  @IsUUID()
  conversationId: string;

  @IsEnum(MessageType)
  type: MessageType;

  @IsString()
  @IsNotEmpty()
  @IsOptional()                    // Optional for non-TEXT types
  content?: string;

  @IsUUID()
  @IsOptional()
  replyToId?: string;
}
```

Apply the global validation pipe in `main.ts`:

```typescript
app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
```

### 4. Pagination Utility

```typescript
// common/types/pagination.types.ts
export interface Paginated<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Helper used in all repositories
export function paginate<T>(items: T[], total: number, page: number, limit: number): Paginated<T> {
  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
```


### 6. Error Handling

Use NestJS built-in HTTP exceptions for REST. For WebSocket, throw `WsException`:

```typescript
// REST — throws 404 with JSON body
throw new NotFoundException(`User with phone ${phone} not found`);

// WebSocket — converted by WsExceptionFilter
throw new WsException('Conversation not found');

// common/filters/ws-exception.filter.ts
@Catch(WsException, HttpException)
export class WsExceptionFilter implements WsExceptionFilter {
  catch(exception: WsException | HttpException, host: ArgumentsHost) {
    const client: Socket = host.switchToWs().getClient();
    const error = exception instanceof WsException
      ? exception.getError()
      : { status: exception.getStatus(), message: exception.message };
    client.emit('exception', { success: false, error });
  }
}
```

---

## Conventions

### Naming Conventions

| Layer | Convention | Example |
|---|---|---|
| Module | `<feature>.module.ts` | `auth.module.ts` |
| Controller | `<feature>.controller.ts` | `messages.controller.ts` |
| Service | `<feature>.service.ts` | `messages.service.ts` |
| Repository | `<feature>.repository.ts` | `messages.repository.ts` |
| Entity | `<feature>.entity.ts` → `<Feature>Entity` | `MessageEntity` |
| DTO | `<action>-<feature>.dto.ts` | `send-message.dto.ts` |
| Guard | `<name>.guard.ts` | `ws-jwt.guard.ts` |
| Gateway | `<name>.gateway.ts` | `chat.gateway.ts` |
| Enum | `E<Name>` | `EConversationType` |

### Directory & Import Rules

- **Absolute imports** always use `@/` alias (`@/common/guards/jwt-auth.guard`).
- **Never import** a feature module's internals from another feature — go through the exported service only.
- **Repository classes** are private to their feature module. Services from other modules must call the owning feature's service, not its repository directly.
- **DTOs** are never reused between features. Define separate classes even when fields overlap.

### Environment Variables

```ini
# .env
DATABASE_URL=postgresql://user:password@localhost:5432/chatapp

JWT_ACCESS_SECRET=<long-random-string>
JWT_REFRESH_SECRET=<different-long-random-string>

CLIENT_URL=http://localhost:3000
```

### Security Checklist

- All cookies: `HttpOnly`, `Secure`, `SameSite=Strict`
- Refresh token cookie scoped to `path: /auth/refresh` only
- Refresh tokens hashed with bcrypt before storage — never stored in plaintext
- Refresh token rotation on every use (reuse detection throws `403`)
- Phone numbers stored normalized (E.164 format, e.g., `+84901234567`)
- All WebSocket handlers behind `WsJwtGuard`
- Participants verified before any message read/write (never trust client-provided `conversationId` without membership check)
