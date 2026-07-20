import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { MessageType } from '@/common/enums';

export class SendMessageDto {
  @IsUUID()
  conversationId: string;

  @IsEnum(MessageType)
  type: MessageType;

  @IsString()
  @IsNotEmpty()
  @IsOptional()
  content?: string;

  @IsUUID()
  @IsOptional()
  replyToId?: string;

  @IsOptional()
  metadata?: Record<string, any>;
}
