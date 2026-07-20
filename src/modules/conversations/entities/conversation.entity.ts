import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ConversationType } from '@/common/enums';
import { MessageEntity } from '../../messages/entities/message.entity';
import { ConversationParticipantEntity } from './conversation-participant.entity';

@Entity('conversations')
export class ConversationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: ConversationType })
  type: ConversationType;

  @Column({ nullable: true })
  groupId: string;

  @ManyToOne(() => MessageEntity, { nullable: true, eager: false })
  @JoinColumn({ name: 'lastMessageId' })
  lastMessage: MessageEntity;

  @Column({ nullable: true })
  lastMessageId: string;

  @OneToMany(
    () => ConversationParticipantEntity,
    (p) => p.conversation,
    { cascade: true },
  )
  participants: ConversationParticipantEntity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
