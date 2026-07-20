import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ChatGateway } from './chat.gateway';
import { GatewayService } from './gateway.service';
import { MessagesModule } from '../messages/messages.module';
import { UsersModule } from '../users/users.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { WsJwtGuard } from '@/common/guards/ws-jwt.guard';

@Module({
  imports: [JwtModule.register({}), MessagesModule, UsersModule, ConversationsModule],
  providers: [ChatGateway, GatewayService, WsJwtGuard],
})
export class GatewayModule {}
