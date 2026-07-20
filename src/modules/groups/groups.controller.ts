import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtUser } from '@/common/types/authenticated-socket.types';
import { GroupsService } from './groups.service';
import { CreateGroupDto } from './dto/create-group.dto';
import { AddMemberDto } from './dto/add-member.dto';

@ApiTags('Groups')
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new group' })
  create(@CurrentUser() user: JwtUser, @Body() dto: CreateGroupDto) {
    return this.groupsService.create(user.userId, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get group info and member list' })
  findOne(@Param('id') id: string) {
    return this.groupsService.findById(id);
  }

  @Post(':id/members')
  @ApiOperation({ summary: 'Add a member to the group (OWNER/ADMIN only)' })
  addMember(
    @CurrentUser() user: JwtUser,
    @Param('id') id: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.groupsService.addMember(id, user.userId, dto);
  }

  @Delete(':id/members/:userId')
  @ApiOperation({ summary: 'Remove a member from the group (OWNER/ADMIN only)' })
  removeMember(
    @CurrentUser() user: JwtUser,
    @Param('id') id: string,
    @Param('userId') targetUserId: string,
  ) {
    return this.groupsService.removeMember(id, user.userId, targetUserId);
  }
}
