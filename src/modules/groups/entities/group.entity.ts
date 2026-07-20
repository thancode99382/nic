import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity';
import { GroupMemberEntity } from './group-member.entity';

@Entity('groups')
export class GroupEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  avatarUrl: string;

  @ManyToOne(() => UserEntity, { eager: true })
  @JoinColumn({ name: 'createdById' })
  createdBy: UserEntity;

  @Column()
  createdById: string;

  @OneToMany(() => GroupMemberEntity, (m) => m.group, { cascade: true })
  members: GroupMemberEntity[];

  @CreateDateColumn()
  createdAt: Date;
}
