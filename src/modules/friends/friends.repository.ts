import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FriendRequestEntity } from './entities/friend-request.entity';
import { FriendRequestStatus } from '@/common/enums';

@Injectable()
export class FriendsRepository {
  private readonly repo = this.dataSource.getRepository(FriendRequestEntity);

  constructor(private readonly dataSource: DataSource) {}

  async findExisting(
    senderId: string,
    receiverId: string,
  ): Promise<FriendRequestEntity | null> {
    return this.repo.findOne({
      where: [
        { senderId, receiverId },
        { senderId: receiverId, receiverId: senderId },
      ],
    });
  }

  async create(senderId: string, receiverId: string): Promise<FriendRequestEntity> {
    const req = this.repo.create({ senderId, receiverId, status: FriendRequestStatus.PENDING });
    return this.repo.save(req);
  }

  async findById(id: string): Promise<FriendRequestEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  async updateStatus(id: string, status: FriendRequestStatus): Promise<FriendRequestEntity> {
    await this.repo.update(id, { status });
    return this.findById(id) as Promise<FriendRequestEntity>;
  }

  async findAcceptedFriends(userId: string): Promise<FriendRequestEntity[]> {
    return this.repo.find({
      where: [
        { senderId: userId, status: FriendRequestStatus.ACCEPTED },
        { receiverId: userId, status: FriendRequestStatus.ACCEPTED },
      ],
    });
  }

  async findIncomingRequests(userId: string): Promise<FriendRequestEntity[]> {
    return this.repo.find({
      where: { receiverId: userId, status: FriendRequestStatus.PENDING },
    });
  }
}
