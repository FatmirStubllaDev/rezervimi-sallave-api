import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';

const userSelect = {
  id: true,
  adUsername: true,
  firstName: true,
  lastName: true,
  email: true,
  department: true,
  position: true,
  role: true,
  isActive: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.user.findMany({
      select: userSelect,
      orderBy: { lastName: 'asc' },
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: userSelect,
    });
    if (!user) throw new NotFoundException('User not found');
    return { ...user, fullName: `${user.firstName} ${user.lastName}` };
  }

  async create(dto: CreateUserDto, actorId: string) {
    const email = dto.email.toLowerCase().trim();
    const adUsername = dto.adUsername.toLowerCase().trim();

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, { adUsername }],
      },
    });
    if (existing) {
      throw new ConflictException('Email or username already exists');
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        adUsername,
        password: await bcrypt.hash(dto.password, 10),
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        department: dto.department.trim(),
        position: dto.position?.trim() || null,
        role: dto.role,
      },
      select: userSelect,
    });

    await this.audit.log({
      userId: actorId,
      action: 'CREATE_USER',
      entityType: 'User',
      entityId: user.id,
      details: `${user.email} (${user.role})`,
    });

    return user;
  }

  async update(id: string, dto: UpdateUserDto, actorId: string) {
    await this.findOne(id);

    const or: { email?: string; adUsername?: string }[] = [];
    if (dto.email) or.push({ email: dto.email.toLowerCase().trim() });
    if (dto.adUsername)
      or.push({ adUsername: dto.adUsername.toLowerCase().trim() });
    if (or.length) {
      const conflict = await this.prisma.user.findFirst({
        where: { id: { not: id }, OR: or },
      });
      if (conflict) {
        throw new ConflictException('Email or username already exists');
      }
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: {
        email: dto.email?.toLowerCase().trim(),
        adUsername: dto.adUsername?.toLowerCase().trim(),
        firstName: dto.firstName?.trim(),
        lastName: dto.lastName?.trim(),
        department: dto.department?.trim(),
        position:
          dto.position === undefined ? undefined : dto.position.trim() || null,
        role: dto.role,
        isActive: dto.isActive,
        ...(dto.password
          ? { password: await bcrypt.hash(dto.password, 10) }
          : {}),
      },
      select: userSelect,
    });

    await this.audit.log({
      userId: actorId,
      action: 'UPDATE_USER',
      entityType: 'User',
      entityId: id,
      details: user.email,
    });

    return user;
  }

  async remove(id: string, actorId: string) {
    if (id === actorId) {
      throw new ForbiddenException('You cannot delete your own account');
    }
    await this.findOne(id);
    await this.prisma.user.delete({ where: { id } });
    await this.audit.log({
      userId: actorId,
      action: 'DELETE_USER',
      entityType: 'User',
      entityId: id,
    });
    return { deleted: true };
  }

  async updateRole(id: string, role: Role, actorId: string) {
    return this.update(id, { role }, actorId);
  }

  async setActive(id: string, isActive: boolean, actorId: string) {
    return this.update(id, { isActive }, actorId);
  }
}
