import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { SignUpDto } from './dto/sign-up.dto';
import { SignInDto } from './dto/sign-in.dto';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async signUp(dto: SignUpDto): Promise<{ message: string }> {
    const existing = await this.usersService.findByPhone(dto.phoneNumber);
    if (existing) throw new ConflictException('Phone number already registered');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    await this.usersService.create({
      phoneNumber: dto.phoneNumber,
      passwordHash,
      displayName: dto.displayName,
    });
    return { message: 'Account created successfully' };
  }

  async signIn(dto: SignInDto, res: Response): Promise<void> {
    const user = await this.usersService.findByPhone(dto.phoneNumber);
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const tokens = this.generateTokens(user.id, user.phoneNumber);
    await this.storeRefreshToken(user.id, tokens.refreshToken);
    this.attachCookies(res, tokens);
  }

  async refresh(userId: string, rawRefreshToken: string, res: Response): Promise<void> {
    const user = await this.usersService.findById(userId);
    if (!user?.refreshTokenHash) throw new ForbiddenException();

    const isValid = await bcrypt.compare(rawRefreshToken, user.refreshTokenHash);
    if (!isValid) throw new ForbiddenException('Refresh token reuse detected');

    const tokens = this.generateTokens(user.id, user.phoneNumber);
    await this.storeRefreshToken(user.id, tokens.refreshToken);
    this.attachCookies(res, tokens);
  }

  async signOut(userId: string, res: Response): Promise<void> {
    await this.usersService.updateRefreshToken(userId, null);
    res.clearCookie('accessToken');
    res.clearCookie('refreshToken', { path: '/auth/refresh' });
  }

  // ─── Private helpers ──────────────────────────────────────────────────────

  private generateTokens(userId: string, phoneNumber: string): Tokens {
    const accessToken = this.jwtService.sign(
      { sub: userId, phoneNumber },
      {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
        expiresIn: '15m',
      },
    );
    const refreshToken = this.jwtService.sign(
      { sub: userId },
      {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: '30d',
      },
    );
    return { accessToken, refreshToken };
  }

  private async storeRefreshToken(userId: string, refreshToken: string): Promise<void> {
    const hash = await bcrypt.hash(refreshToken, 10);
    await this.usersService.updateRefreshToken(userId, hash);
  }

  private attachCookies(res: Response, tokens: Tokens): void {
    const isProd = this.config.get('NODE_ENV') === 'production';
    res.cookie('accessToken', tokens.accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      path: '/auth/refresh',
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }
}
