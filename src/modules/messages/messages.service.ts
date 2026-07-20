import { Injectable } from '@nestjs/common';
import { MessagesRepository } from './messages.repository';
import { ConversationsService } from '../conversations/conversations.service';
import { SendMessageDto } from './dto/send-message.dto';
import { MessageEntity } from './entities/message.entity';

@Injectable()
export class MessagesService {
  constructor(
    private readonly messagesRepository: MessagesRepository,
    private readonly conversationsService: ConversationsService,
  ) {}

  async create(senderId: string, dto: SendMessageDto): Promise<MessageEntity> {
    // Verify sender is a participant before writing
    await this.conversationsService.assertParticipant(senderId, dto.conversationId);

    const message = await this.messagesRepository.create(senderId, dto);

    // Update conversation's lastMessage pointer to drive sidebar ordering
    await this.conversationsService.updateLastMessage(dto.conversationId, message.id);

    return message;
  }

  async findHistory(
    userId: string,
    conversationId: string,
    cursor?: string,
    limit = 30,
  ): Promise<MessageEntity[]> {
    await this.conversationsService.assertParticipant(userId, conversationId);
    return this.messagesRepository.findByConversation(conversationId, cursor, limit);
  }

  async markRead(userId: string, conversationId: string): Promise<void> {
    await this.conversationsService.assertParticipant(userId, conversationId);
    await this.conversationsService.markRead(userId, conversationId);
  }
}
