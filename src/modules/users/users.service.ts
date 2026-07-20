import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from './users.repository';
import { UserEntity } from './entities/user.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { FriendRequestEntity } from '../friends/entities/friend-request.entity';
import { DataSource } from 'typeorm';
import { FriendRequestStatus } from '@/common/enums';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly dataSource: DataSource,
  ) {}

  async create(data: Partial<UserEntity>): Promise<UserEntity> {
    return this.usersRepository.create(data);
  }

  async findById(id: string): Promise<UserEntity> {
    const user = await this.usersRepository.findById(id);
    if (!user) throw new NotFoundException(`User not found`);
    return user;
  }

  async findByPhone(phoneNumber: string): Promise<UserEntity | null> {
    return this.usersRepository.findByPhone(phoneNumber);
  }

  async findIdsByPhones(phoneNumbers: string[]): Promise<string[]> {
    const users = await this.usersRepository.findByPhones(phoneNumbers);
    return users.map((u) => u.id);
  }

  async searchByPhone(query: string): Promise<UserEntity[]> {
    return this.usersRepository.searchByPhone(query);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<UserEntity> {
    return this.usersRepository.update(userId, dto);
  }

  async setOnlineStatus(
    userId: string,
    isOnline: boolean,
    lastSeenAt?: Date,
  ): Promise<void> {
    return this.usersRepository.setOnlineStatus(userId, isOnline, lastSeenAt);
  }

  async updateRefreshToken(
    userId: string,
    hash: string | null,
  ): Promise<void> {
    return this.usersRepository.updateRefreshToken(userId, hash);
  }

  async getFriendIds(userId: string): Promise<string[]> {
    const results = await this.dataSource
      .getRepository(FriendRequestEntity)
      .createQueryBuilder('fr')
      .where(
        '(fr.senderId = :userId OR fr.receiverId = :userId) AND fr.status = :status',
        { userId, status: FriendRequestStatus.ACCEPTED },
      )
      .select(['fr.senderId', 'fr.receiverId'])
      .getRawMany();

    return results.map((r) =>
      r.fr_sender_id === userId ? r.fr_receiver_id : r.fr_sender_id,
    );
  }
}
