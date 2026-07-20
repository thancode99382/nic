import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MessageEntity } from './entities/message.entity';
import { SendMessageDto } from './dto/send-message.dto';

@Injectable()
export class MessagesRepository {
  private readonly repo = this.dataSource.getRepository(MessageEntity);

  constructor(private readonly dataSource: DataSource) {}

  async create(
    senderId: string,
    dto: SendMessageDto,
  ): Promise<MessageEntity> {
    const message = this.repo.create({
      senderId,
      conversationId: dto.conversationId,
      type: dto.type,
      content: dto.content,
      metadata: dto.metadata,
      replyToId: dto.replyToId,
    });
    const saved = await this.repo.save(message);
    return this.findById(saved.id) as Promise<MessageEntity>;
  }

  async findById(id: string): Promise<MessageEntity | null> {
    return this.repo.findOne({
      where: { id },
      relations: {
        sender: true,
        replyTo: { sender: true },
      },
    });
  }

  async findByConversation(
    conversationId: string,
    cursor?: string,
    limit = 30,
  ): Promise<MessageEntity[]> {
    const qb = this.repo
      .createQueryBuilder('m')
      .where('m.conversationId = :conversationId', { conversationId })
      .andWhere('m.isDeleted = false')
      .leftJoinAndSelect('m.sender', 's')
      .leftJoinAndSelect('m.replyTo', 'r')
      .leftJoinAndSelect('r.sender', 'rs')
      .orderBy('m.createdAt', 'DESC')
      .take(limit);

    if (cursor) {
      qb.andWhere('m.createdAt < :cursor', { cursor: new Date(cursor) });
    }

    return qb.getMany();
  }

  async softDelete(id: string): Promise<void> {
    await this.repo.update(id, { isDeleted: true, content: undefined });
  }
}
