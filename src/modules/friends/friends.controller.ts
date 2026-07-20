import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtUser } from '@/common/types/authenticated-socket.types';
import { FriendsService } from './friends.service';
import { SendFriendRequestDto } from './dto/send-friend-request.dto';

@ApiTags('Friends')
@Controller('friends')
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

  @Post('request')
  @ApiOperation({ summary: 'Send a friend request by phone number' })
  sendRequest(
    @CurrentUser() user: JwtUser,
    @Body() dto: SendFriendRequestDto,
  ) {
    return this.friendsService.sendRequest(user.userId, dto);
  }

  @Patch('request/:id/accept')
  @ApiOperation({ summary: 'Accept a pending friend request' })
  accept(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.friendsService.acceptRequest(id, user.userId);
  }

  @Patch('request/:id/reject')
  @ApiOperation({ summary: 'Reject a pending friend request' })
  reject(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.friendsService.rejectRequest(id, user.userId);
  }

  @Get()
  @ApiOperation({ summary: 'List all accepted friends' })
  list(@CurrentUser() user: JwtUser) {
    return this.friendsService.listFriends(user.userId);
  }

  @Get('requests/incoming')
  @ApiOperation({ summary: 'List pending incoming friend requests' })
  incoming(@CurrentUser() user: JwtUser) {
    return this.friendsService.listIncomingRequests(user.userId);
  }
}
