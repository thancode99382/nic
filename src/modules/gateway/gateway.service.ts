import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';
import { UsersService } from '../users/users.service';
import { ConversationsService } from '../conversations/conversations.service';
import { AuthenticatedSocket } from '@/common/types/authenticated-socket.types';

@Injectable()
export class GatewayService {
  constructor(
    private readonly usersService: UsersService,
    private readonly conversationsService: ConversationsService,
  ) {}

  async handleConnect(client: AuthenticatedSocket, server: Server): Promise<void> {
    const { userId } = client.data.user;

    // Join all conversation rooms this user belongs to
    const conversations = await this.conversationsService.findAllByUserId(userId);
    conversations.forEach((c) => client.join(`conversation:${c.id}`));

    // Personal room for direct notifications (friend requests, new DMs, etc.)
    client.join(`user:${userId}`);

    // Mark user online and broadcast to friends
    await this.usersService.setOnlineStatus(userId, true);
    const friendIds = await this.usersService.getFriendIds(userId);
    friendIds.forEach((friendId) => {
      server.to(`user:${friendId}`).emit('presence:update', {
        userId,
        isOnline: true,
      });
    });
  }

  async handleDisconnect(client: AuthenticatedSocket, server: Server): Promise<void> {
    const { userId } = client.data.user;
    const lastSeenAt = new Date();

    await this.usersService.setOnlineStatus(userId, false, lastSeenAt);

    const friendIds = await this.usersService.getFriendIds(userId);
    friendIds.forEach((friendId) => {
      server.to(`user:${friendId}`).emit('presence:update', {
        userId,
        isOnline: false,
        lastSeenAt,
      });
    });
  }
}
