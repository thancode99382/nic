import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GroupsRepository } from './groups.repository';
import { UsersService } from '../users/users.service';
import { ConversationsService } from '../conversations/conversations.service';
import { GroupEntity } from './entities/group.entity';
import { GroupRole } from '@/common/enums';
import { CreateGroupDto } from './dto/create-group.dto';
import { AddMemberDto } from './dto/add-member.dto';

@Injectable()
export class GroupsService {
  constructor(
    private readonly groupsRepository: GroupsRepository,
    private readonly usersService: UsersService,
    private readonly conversationsService: ConversationsService,
  ) {}

  async create(creatorId: string, dto: CreateGroupDto): Promise<GroupEntity> {
    // 1. Create group
    const group = await this.groupsRepository.create({
      name: dto.name,
      avatarUrl: dto.avatarUrl,
      createdById: creatorId,
    });

    // 2. Resolve phone numbers to user IDs
    const memberIds = await this.usersService.findIdsByPhones(dto.phoneNumbers);

    // 3. Add creator as OWNER + all resolved members
    await this.groupsRepository.addMembers(group.id, [
      { userId: creatorId, role: GroupRole.OWNER },
      ...memberIds.map((id) => ({ userId: id, role: GroupRole.MEMBER })),
    ]);

    // 4. Create a GROUP-type conversation
    await this.conversationsService.createGroupConversation(group.id, [
      creatorId,
      ...memberIds,
    ]);

    return this.groupsRepository.findById(group.id) as Promise<GroupEntity>;
  }

  async findById(id: string): Promise<GroupEntity> {
    const group = await this.groupsRepository.findById(id);
    if (!group) throw new NotFoundException('Group not found');
    return group;
  }

  async addMember(groupId: string, requesterId: string, dto: AddMemberDto): Promise<void> {
    await this.assertAdminOrOwner(groupId, requesterId);

    const user = await this.usersService.findByPhone(dto.phoneNumber);
    if (!user) throw new NotFoundException(`User with phone ${dto.phoneNumber} not found`);

    await this.groupsRepository.addMember(groupId, user.id);

    // Also add them to the group conversation
    const conversationId = await this.groupsRepository.findConversationIdByGroup(groupId);
    if (conversationId) {
      await this.conversationsService.addParticipant(conversationId, user.id);
    }
  }

  async removeMember(groupId: string, requesterId: string, targetUserId: string): Promise<void> {
    await this.assertAdminOrOwner(groupId, requesterId);

    await this.groupsRepository.removeMember(groupId, targetUserId);

    const conversationId = await this.groupsRepository.findConversationIdByGroup(groupId);
    if (conversationId) {
      await this.conversationsService.removeParticipant(conversationId, targetUserId);
    }
  }

  private async assertAdminOrOwner(groupId: string, userId: string): Promise<void> {
    const member = await this.groupsRepository.findMember(groupId, userId);
    if (!member) throw new ForbiddenException('Not a group member');
    if (member.role === GroupRole.MEMBER) throw new ForbiddenException('Insufficient permissions');
  }
}
