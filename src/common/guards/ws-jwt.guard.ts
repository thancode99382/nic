import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, TokenExpiredError } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { AuthenticatedSocket } from '@/common/types/authenticated-socket.types';

@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const client: Socket = context.switchToWs().getClient();

    const token =
      client.handshake.auth?.token ||
      this.extractCookie(client.handshake.headers.cookie ?? '', 'accessToken');

    if (!token) throw new WsException('Unauthorized');

    try {
      const payload = this.jwtService.verify(token, {
        secret: this.config.get<string>('JWT_ACCESS_SECRET'),
      });
      (client as AuthenticatedSocket).data.user = {
        userId: payload.sub,
        phoneNumber: payload.phoneNumber,
      };
      return true;
    } catch (err) {
      if (err instanceof TokenExpiredError) {
        throw new WsException('Token expired');
      }
      throw new WsException('Invalid or expired token');
    }
  }

  private extractCookie(cookieHeader: string, name: string): string | null {
    if (!cookieHeader) return null;
    const match = cookieHeader.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  }
}
  