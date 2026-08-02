import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
} from 'class-validator';

export class CreateRoomDto {
  @ApiProperty({ example: 'P31' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacity?: number;

  @ApiProperty({ default: true })
  @IsBoolean()
  translationEquipment: boolean;

  @ApiProperty({ default: true })
  @IsBoolean()
  audioEquipment: boolean;

  @ApiProperty({ example: '#2563eb' })
  @IsString()
  color: string;

  @ApiPropertyOptional({ example: '00:00', description: 'Rooms operate 24/7 by default' })
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  availableFrom?: string;

  @ApiPropertyOptional({ example: '23:59', description: 'Rooms operate 24/7 by default' })
  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  availableTo?: string;
}

export class UpdateRoomDto extends PartialType(CreateRoomDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
