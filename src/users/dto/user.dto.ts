import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'emri.mbiemri@outlook.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'emri.mbiemri' })
  @IsString()
  @MinLength(2)
  adUsername: string;

  @ApiProperty({ example: 'password123' })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiProperty({ example: 'Emri' })
  @IsString()
  @MinLength(2)
  firstName: string;

  @ApiProperty({ example: 'Mbiemri' })
  @IsString()
  @MinLength(2)
  lastName: string;

  @ApiProperty({ example: 'Finance' })
  @IsString()
  @MinLength(2)
  department: string;

  @ApiPropertyOptional({ example: 'Officer' })
  @IsOptional()
  @IsString()
  position?: string;

  @ApiProperty({ enum: Role, default: Role.USER })
  @IsEnum(Role)
  role: Role;
}

export class UpdateUserDto extends PartialType(CreateUserDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
