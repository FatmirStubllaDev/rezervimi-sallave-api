import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  listGroups() {
    return this.prisma.allowedAdGroup.findMany({ orderBy: { groupName: 'asc' } });
  }

  async addGroup(
    groupName: string,
    description: string | undefined,
    actorId: string,
  ) {
    const group = await this.prisma.allowedAdGroup.create({
      data: { groupName, description },
    });
    await this.audit.log({
      userId: actorId,
      action: 'ADD_AD_GROUP',
      entityType: 'AllowedAdGroup',
      entityId: group.id,
      details: groupName,
    });
    return group;
  }

  async setGroupActive(id: string, isActive: boolean, actorId: string) {
    const existing = await this.prisma.allowedAdGroup.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Group not found');
    const group = await this.prisma.allowedAdGroup.update({
      where: { id },
      data: { isActive },
    });
    await this.audit.log({
      userId: actorId,
      action: isActive ? 'ENABLE_AD_GROUP' : 'DISABLE_AD_GROUP',
      entityType: 'AllowedAdGroup',
      entityId: id,
    });
    return group;
  }
}
