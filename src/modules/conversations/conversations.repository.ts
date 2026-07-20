import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConversationEntity } from './entities/conversation.entity';
import { ConversationParticipantEntity } from './entities/conversation-participant.entity';
import { ConversationType } from '@/common/enums';
import { PaginationQuery, paginate, Paginated } from '@/common/types/pagination.types';

@Injectable()
export class ConversationsRepository {
  private readonly repo = this.dataSource.getRepository(ConversationEntity);
  private readonly participantRepo = this.dataSource.getRepository(ConversationParticipantEntity);

  constructor(private readonly dataSource: DataSource) {}

  async findAllForUser(
    userId: string,
    pagination: PaginationQuery,
  ): Promise<Paginated<ConversationEntity>> {
    const [items, total] = await this.repo
      .createQueryBuilder('c')
      .innerJoin('c.participants', 'p', 'p.userId = :userId', { userId })
      .leftJoinAndSelect('c.lastMessage', 'lm')
      .leftJoinAndSelect('lm.sender', 'lms')
      .leftJoinAndSelect('c.participants', 'allP')
      .leftJoinAndSelect('allP.user', 'pu')
      .orderBy('c.updatedAt', 'DESC')
      .skip((pagination.page - 1) * pagination.limit)
      .take(pagination.limit)
      .getManyAndCount();

    return paginate(items, total, pagination.page, pagination.limit);
  }

  async findById(id: string): Promise<ConversationEntity | null> {
    return this.repo.findOne({
      where: { id },
      relations: {
        lastMessage: { sender: true },
        participants: { user: true },
      },
    });
  }

  async findAllByUserId(userId: string): Promise<ConversationEntity[]> {
    return this.repo
      .createQueryBuilder('c')
      .innerJoin('c.participants', 'p', 'p.userId = :userId', { userId })
      .getMany();
  }

  async findDirectConversation(
    userIdA: string,
    userIdB: string,
  ): Promise<ConversationEntity | null> {
    return this.repo
      .createQueryBuilder('c')
      .innerJoin('c.participants', 'pA', 'pA.userId = :userIdA', { userIdA })
      .innerJoin('c.participants', 'pB', 'pB.userId = :userIdB', { userIdB })
      .where('c.type = :type', { type: ConversationType.DIRECT })
      .getOne();
  }

  async createDirect(userIdA: string, userIdB: string): Promise<ConversationEntity> {
    const conversation = this.repo.create({ type: ConversationType.DIRECT });
    const saved = await this.repo.save(conversation);
    await this.participantRepo.save([
      { userId: userIdA, conversationId: saved.id },
      { userId: userIdB, conversationId: saved.id },
    ]);
    return this.findById(saved.id) as Promise<ConversationEntity>;
  }

  async createGroup(groupId: string, memberIds: string[]): Promise<ConversationEntity> {
    const conversation = this.repo.create({
      type: ConversationType.GROUP,
      groupId,
    });
    const saved = await this.repo.save(conversation);
    await this.participantRepo.save(
      memberIds.map((userId) => ({ userId, conversationId: saved.id })),
    );
    return this.findById(saved.id) as Promise<ConversationEntity>;
  }

  async addParticipant(conversationId: string, userId: string): Promise<void> {
    const exists = await this.participantRepo.findOne({
      where: { conversationId, userId },
    });
    if (!exists) {
      await this.participantRepo.save({ conversationId, userId });
    }
  }

  async removeParticipant(conversationId: string, userId: string): Promise<void> {
    await this.participantRepo.delete({ conversationId, userId });
  }

  async markRead(userId: string, conversationId: string): Promise<void> {
    await this.participantRepo.update(
      { userId, conversationId },
      { lastReadAt: new Date() },
    );
  }

  async updateLastMessage(conversationId: string, messageId: string): Promise<void> {
    await this.repo.update(conversationId, { lastMessageId: messageId });
  }

  async isParticipant(userId: string, conversationId: string): Promise<boolean> {
    const p = await this.participantRepo.findOne({ where: { userId, conversationId } });
    return !!p;
  }
}
