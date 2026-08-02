import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateRoomDto, UpdateRoomDto } from './dto/room.dto';

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll(activeOnly = false) {
    return this.prisma.room.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const room = await this.prisma.room.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Room not found');
    return room;
  }

  async create(dto: CreateRoomDto, actorId: string) {
    const room = await this.prisma.room.create({ data: dto });
    await this.audit.log({
      userId: actorId,
      action: 'CREATE_ROOM',
      entityType: 'Room',
      entityId: room.id,
      details: room.name,
    });
    return room;
  }

  async update(id: string, dto: UpdateRoomDto, actorId: string) {
    await this.findOne(id);
    const room = await this.prisma.room.update({ where: { id }, data: dto });
    await this.audit.log({
      userId: actorId,
      action: 'UPDATE_ROOM',
      entityType: 'Room',
      entityId: id,
      details: room.name,
    });
    return room;
  }
}
