import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtUser } from '@/common/types/authenticated-socket.types';
import { MessagesService } from './messages.service';

@ApiTags('Messages')
@Controller('messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get()
  @ApiOperation({ summary: 'Paginated (cursor-based) message history for a conversation' })
  findHistory(
    @CurrentUser() user: JwtUser,
    @Query('conversationId') conversationId: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit = 30,
  ) {
    return this.messagesService.findHistory(user.userId, conversationId, cursor, +limit);
  }
}
