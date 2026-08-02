import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AccessService } from './access.service';

class CreateGroupDto {
  @ApiProperty({ example: 'MRRS-Users' })
  @IsString()
  @MinLength(2)
  groupName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

class SetActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

@ApiTags('access')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('access')
export class AccessController {
  constructor(private readonly accessService: AccessService) {}

  @Get('groups')
  listGroups() {
    return this.accessService.listGroups();
  }

  @Post('groups')
  addGroup(@Body() dto: CreateGroupDto, @CurrentUser() user: JwtPayload) {
    return this.accessService.addGroup(dto.groupName, dto.description, user.sub);
  }

  @Patch('groups/:id')
  setActive(
    @Param('id') id: string,
    @Body() dto: SetActiveDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.accessService.setGroupActive(id, dto.isActive, user.sub);
  }
}
