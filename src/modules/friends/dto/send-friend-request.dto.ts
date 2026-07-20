import { IsPhoneNumber, IsString } from 'class-validator';

export class SendFriendRequestDto {
  @IsString()
  phoneNumber: string;
}
