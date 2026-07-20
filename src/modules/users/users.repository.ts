import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserEntity } from './entities/user.entity';

@Injectable()
export class UsersRepository {
  private readonly repo = this.dataSource.getRepository(UserEntity);

  constructor(private readonly dataSource: DataSource) {}

  async create(data: Partial<UserEntity>): Promise<UserEntity> {
    const user = this.repo.create(data);
    return this.repo.save(user);
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  async findByPhone(phoneNumber: string): Promise<UserEntity | null> {
    return this.repo.findOne({ where: { phoneNumber } });
  }

  async findByPhones(phoneNumbers: string[]): Promise<UserEntity[]> {
    if (!phoneNumbers.length) return [];
    return this.repo
      .createQueryBuilder('u')
      .where('u.phoneNumber IN (:...phoneNumbers)', { phoneNumbers })
      .getMany();
  }

  async searchByPhone(query: string): Promise<UserEntity[]> {
    return this.repo
      .createQueryBuilder('u')
      .where('u.phoneNumber ILIKE :query', { query: `%${query}%` })
      .limit(20)
      .getMany();
  }

  async update(id: string, data: Partial<UserEntity>): Promise<UserEntity> {
    await this.repo.update(id, data);
    return this.findById(id) as Promise<UserEntity>;
  }

  async setOnlineStatus(
    id: string,
    isOnline: boolean,
    lastSeenAt?: Date,
  ): Promise<void> {
    const update: Partial<UserEntity> = { isOnline };
    if (lastSeenAt !== undefined) update.lastSeenAt = lastSeenAt;
    await this.repo.update(id, update);
  }

  async updateRefreshToken(
    id: string,
    refreshTokenHash: string | null,
  ): Promise<void> {
    await this.repo.update(id, { refreshTokenHash: refreshTokenHash ?? undefined });
  }
}
