import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity';
import { ConversationEntity } from './conversation.entity';
import { Exclude } from 'class-transformer';

@Entity('conversation_participants')
export class ConversationParticipantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => UserEntity, { eager: true })
  @JoinColumn({ name: 'userId' })
  user: UserEntity;

  @Column()
  userId: string;

  @ManyToOne(() => ConversationEntity, (c) => c.participants, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversationId' })
  @Exclude()
  conversation: ConversationEntity;

  @Column()
  conversationId: string;

  @Column({ type: 'timestamp', nullable: true })
  lastReadAt: Date;

  @Column({ default: false })
  isMuted: boolean;

  @CreateDateColumn()
  joinedAt: Date;
}
