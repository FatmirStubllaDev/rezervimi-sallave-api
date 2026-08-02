import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { IsDateString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ReportsService } from './reports.service';

class ReportQueryDto {
  @ApiProperty()
  @IsDateString()
  from: string;

  @ApiProperty()
  @IsDateString()
  to: string;
}

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  summary(@Query() query: ReportQueryDto) {
    return this.reportsService.summary(query.from, query.to);
  }

  @Get('export/excel')
  async excel(@Query() query: ReportQueryDto, @Res() res: Response) {
    const buffer = await this.reportsService.toExcel(query.from, query.to);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mrrs-report.xlsx"',
    );
    res.send(buffer);
  }

  @Get('export/pdf')
  async pdf(@Query() query: ReportQueryDto, @Res() res: Response) {
    const buffer = await this.reportsService.toPdf(query.from, query.to);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="mrrs-report.pdf"',
    );
    res.send(buffer);
  }
}
