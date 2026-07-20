import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtUser } from '@/common/types/authenticated-socket.types';
import { ConversationsService } from './conversations.service';

@ApiTags('Conversations')
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Get()
  @ApiOperation({ summary: 'Paginated conversation list (sidebar)' })
  findAll(
    @CurrentUser() user: JwtUser,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ) {
    return this.conversationsService.findAllForUser(user.userId, +page, +limit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Single conversation with participants' })
  findOne(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.conversationsService.findById(id, user.userId);
  }
}
