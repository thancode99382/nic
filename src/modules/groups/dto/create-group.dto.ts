import { IsArray, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateGroupDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsUrl()
  @IsOptional()
  avatarUrl?: string;

  @IsArray()
  @IsString({ each: true })
  phoneNumbers: string[];
}
