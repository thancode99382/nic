import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FriendsRepository } from './friends.repository';
import { UsersService } from '../users/users.service';
import { FriendRequestStatus } from '@/common/enums';
import { FriendRequestEntity } from './entities/friend-request.entity';
import { SendFriendRequestDto } from './dto/send-friend-request.dto';

@Injectable()
export class FriendsService {
  constructor(
    private readonly friendsRepository: FriendsRepository,
    private readonly usersService: UsersService,
  ) {}

  async sendRequest(senderId: string, dto: SendFriendRequestDto): Promise<FriendRequestEntity> {
    const receiver = await this.usersService.findByPhone(dto.phoneNumber);
    if (!receiver) throw new NotFoundException(`User with phone ${dto.phoneNumber} not found`);
    if (receiver.id === senderId) throw new BadRequestException('Cannot send request to yourself');

    const existing = await this.friendsRepository.findExisting(senderId, receiver.id);
    if (existing) throw new BadRequestException('Friend request already exists');

    return this.friendsRepository.create(senderId, receiver.id);
  }

  async acceptRequest(requestId: string, userId: string): Promise<FriendRequestEntity> {
    const request = await this.findRequestOrThrow(requestId);
    if (request.receiverId !== userId) throw new ForbiddenException();
    if (request.status !== FriendRequestStatus.PENDING)
      throw new BadRequestException('Request is not pending');
    return this.friendsRepository.updateStatus(requestId, FriendRequestStatus.ACCEPTED);
  }

  async rejectRequest(requestId: string, userId: string): Promise<FriendRequestEntity> {
    const request = await this.findRequestOrThrow(requestId);
    if (request.receiverId !== userId) throw new ForbiddenException();
    if (request.status !== FriendRequestStatus.PENDING)
      throw new BadRequestException('Request is not pending');
    return this.friendsRepository.updateStatus(requestId, FriendRequestStatus.REJECTED);
  }

  async listFriends(userId: string): Promise<FriendRequestEntity[]> {
    return this.friendsRepository.findAcceptedFriends(userId);
  }

  async listIncomingRequests(userId: string): Promise<FriendRequestEntity[]> {
    return this.friendsRepository.findIncomingRequests(userId);
  }

  private async findRequestOrThrow(id: string): Promise<FriendRequestEntity> {
    const req = await this.friendsRepository.findById(id);
    if (!req) throw new NotFoundException('Friend request not found');
    return req;
  }
}
