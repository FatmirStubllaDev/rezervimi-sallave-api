import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { EmailService } from './email.service';

@ApiTags('emails')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('emails')
export class EmailController {
  constructor(private readonly emailService: EmailService) {}

  @Get('outbox')
  @ApiOperation({
    summary: 'Recent sent emails (includes Ethereal preview URLs in dev)',
  })
  outbox() {
    return this.emailService.getOutbox();
  }
}
