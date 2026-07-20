import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConversationsRepository } from './conversations.repository';
import { ConversationEntity } from './entities/conversation.entity';
import { Paginated } from '@/common/types/pagination.types';

@Injectable()
export class ConversationsService {
  constructor(private readonly conversationsRepository: ConversationsRepository) {}

  async findAllForUser(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<Paginated<ConversationEntity>> {
    return this.conversationsRepository.findAllForUser(userId, { page, limit });
  }

  async findById(id: string, userId: string): Promise<ConversationEntity> {
    const conversation = await this.conversationsRepository.findById(id);
    if (!conversation) throw new NotFoundException('Conversation not found');
    const isMember = await this.conversationsRepository.isParticipant(userId, id);
    if (!isMember) throw new ForbiddenException('Not a participant');
    return conversation;
  }

  async findAllByUserId(userId: string): Promise<ConversationEntity[]> {
    return this.conversationsRepository.findAllByUserId(userId);
  }

  async getOrCreateDirect(
    userIdA: string,
    userIdB: string,
  ): Promise<ConversationEntity> {
    const existing = await this.conversationsRepository.findDirectConversation(
      userIdA,
      userIdB,
    );
    if (existing) return existing;
    return this.conversationsRepository.createDirect(userIdA, userIdB);
  }

  async createGroupConversation(
    groupId: string,
    memberIds: string[],
  ): Promise<ConversationEntity> {
    return this.conversationsRepository.createGroup(groupId, memberIds);
  }

  async addParticipant(conversationId: string, userId: string): Promise<void> {
    return this.conversationsRepository.addParticipant(conversationId, userId);
  }

  async removeParticipant(conversationId: string, userId: string): Promise<void> {
    return this.conversationsRepository.removeParticipant(conversationId, userId);
  }

  async markRead(userId: string, conversationId: string): Promise<void> {
    return this.conversationsRepository.markRead(userId, conversationId);
  }

  async updateLastMessage(conversationId: string, messageId: string): Promise<void> {
    return this.conversationsRepository.updateLastMessage(conversationId, messageId);
  }

  async assertParticipant(userId: string, conversationId: string): Promise<void> {
    const isMember = await this.conversationsRepository.isParticipant(userId, conversationId);
    if (!isMember) throw new ForbiddenException('Not a participant of this conversation');
  }
}
