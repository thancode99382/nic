import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { GroupEntity } from './entities/group.entity';
import { GroupMemberEntity } from './entities/group-member.entity';
import { GroupRole } from '@/common/enums';

@Injectable()
export class GroupsRepository {
  private readonly groupRepo = this.dataSource.getRepository(GroupEntity);
  private readonly memberRepo = this.dataSource.getRepository(GroupMemberEntity);

  constructor(private readonly dataSource: DataSource) {}

  async create(data: Partial<GroupEntity>): Promise<GroupEntity> {
    const group = this.groupRepo.create(data);
    return this.groupRepo.save(group);
  }

  async findById(id: string): Promise<GroupEntity | null> {
    return this.groupRepo.findOne({
      where: { id },
      relations: {
        createdBy: true,
        members: { user: true },
      },
    });
  }

  async addMembers(
    groupId: string,
    members: { userId: string; role: GroupRole }[],
  ): Promise<void> {
    const entities = members.map((m) =>
      this.memberRepo.create({ groupId, userId: m.userId, role: m.role }),
    );
    await this.memberRepo.save(entities);
  }

  async addMember(groupId: string, userId: string, role = GroupRole.MEMBER): Promise<void> {
    const existing = await this.memberRepo.findOne({ where: { groupId, userId } });
    if (!existing) {
      await this.memberRepo.save(this.memberRepo.create({ groupId, userId, role }));
    }
  }

  async removeMember(groupId: string, userId: string): Promise<void> {
    await this.memberRepo.delete({ groupId, userId });
  }

  async findMember(groupId: string, userId: string): Promise<GroupMemberEntity | null> {
    return this.memberRepo.findOne({ where: { groupId, userId } });
  }

  async findConversationIdByGroup(groupId: string): Promise<string | null> {
    // The conversation.groupId links back to this group
    const result = await this.dataSource.query(
      `SELECT id FROM conversations WHERE "groupId" = $1 LIMIT 1`,
      [groupId],
    );
    return result?.[0]?.id ?? null;
  }
}
