import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { UseFilters, UseGuards } from '@nestjs/common';
import { Server } from 'socket.io';
import { WsJwtGuard } from '@/common/guards/ws-jwt.guard';
import { WsExceptionFilter } from '@/common/filters/ws-exception.filter';
import { AuthenticatedSocket } from '@/common/types/authenticated-socket.types';
import { SocketAckResponse } from '@/common/types/socket-ack.types';
import { MessagesService } from '../messages/messages.service';
import { GatewayService } from './gateway.service';
import { SendMessageDto } from '../messages/dto/send-message.dto';
import { MarkReadDto } from '../messages/dto/mark-read.dto';
import { TypingDto } from '../messages/dto/typing.dto';
import { MessageEntity } from '../messages/entities/message.entity';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { instanceToPlain } from 'class-transformer';

@WebSocketGateway({
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  },
  transports: ['websocket'],
  namespace: '/chat',
})
@UseGuards(WsJwtGuard)
@UseFilters(WsExceptionFilter)
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private readonly messagesService: MessagesService,
    private readonly gatewayService: GatewayService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async handleConnection(client: AuthenticatedSocket): Promise<void> {
    try {
      const token =
        client.handshake.auth?.token ||
        this.extractCookie(client.handshake.headers.cookie ?? '', 'accessToken');

      if (!token) throw new Error('No token');

      const payload = this.jwtService.verify(token, {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
      });

      client.data.user = {
        userId: payload.sub,
        phoneNumber: payload.phoneNumber,
      };

      await this.gatewayService.handleConnect(client, this.server);
    } catch (err) {
      client.disconnect();
    }
  }

  private extractCookie(cookieHeader: string, name: string): string | null {
    if (!cookieHeader) return null;
    const match = cookieHeader.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  }

  async handleDisconnect(client: AuthenticatedSocket): Promise<void> {
    if (!client.data?.user) return;
    await this.gatewayService.handleDisconnect(client, this.server);
  }

  // ─── Messaging ────────────────────────────────────────────────────────────

  @SubscribeMessage('message:send')
  async handleSendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() dto: SendMessageDto,
  ): Promise<SocketAckResponse<MessageEntity>> {
    try {
      const message = await this.messagesService.create(
        client.data.user.userId,
        dto,
      );
      const plainMessage = instanceToPlain(message);
      // Broadcast to all participants in the conversation room
      this.server
        .to(`conversation:${dto.conversationId}`)
        .emit('message:new', plainMessage);
      return { success: true, data: plainMessage as any };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  @SubscribeMessage('message:read')
  async handleMarkRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() dto: MarkReadDto,
  ): Promise<SocketAckResponse<void>> {
    try {
      await this.messagesService.markRead(
        client.data.user.userId,
        dto.conversationId,
      );
      this.server
        .to(`conversation:${dto.conversationId}`)
        .emit('message:read_receipt', {
          conversationId: dto.conversationId,
          readBy: client.data.user.userId,
          readAt: new Date(),
        });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // ─── Typing indicators ───────────────────────────────────────────────────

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
