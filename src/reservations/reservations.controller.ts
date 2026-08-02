import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReservationStatus, Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  CalendarQueryDto,
  CreateReservationDto,
  RejectReservationDto,
  UpdateReservationDto,
} from './dto/reservation.dto';
import { ReservationsService } from './reservations.service';

@ApiTags('reservations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Main dashboard metrics' })
  dashboard() {
    return this.reservationsService.dashboard();
  }

  @Get('reservations/mine')
  mine(@CurrentUser() user: JwtPayload) {
    return this.reservationsService.findMine(user.sub);
  }

  @Get('reservations/calendar')
  calendar(@Query() query: CalendarQueryDto) {
    return this.reservationsService.calendar(query.from, query.to, query.roomId);
  }

  @Get('reservations')
  @Roles(Role.ADMIN)
  findAll(@Query('status') status?: ReservationStatus) {
    return this.reservationsService.findAll(status);
  }

  @Post('reservations')
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateReservationDto) {
    return this.reservationsService.create(user.sub, dto);
  }

  @Patch('reservations/:id')
  update(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateReservationDto,
  ) {
    return this.reservationsService.update(
      id,
      user.sub,
      user.role as Role,
      dto,
    );
  }

  @Post('reservations/:id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.reservationsService.cancel(id, user.sub, user.role as Role);
  }

  @Post('reservations/:id/approve')
  @Roles(Role.ADMIN)
  approve(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.reservationsService.approve(id, user.sub);
  }

  @Post('reservations/:id/reject')
  @Roles(Role.ADMIN)
  reject(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @Body() dto: RejectReservationDto,
  ) {
    return this.reservationsService.reject(id, user.sub, dto.reason);
  }
}
