import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ReservationStatus, Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { EmailService, type SentEmailResult } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateReservationDto,
  UpdateReservationDto,
} from './dto/reservation.dto';

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  async create(userId: string, dto: CreateReservationDto) {
    const start = new Date(dto.startDateTime);
    const end = new Date(dto.endDateTime);
    this.assertTimeRange(start, end);

    const room = await this.prisma.room.findUnique({ where: { id: dto.roomId } });
    if (!room || !room.isActive) {
      throw new BadRequestException('Room is not available');
    }
    if (room.capacity && dto.participants > room.capacity) {
      throw new BadRequestException('Participants exceed room capacity');
    }
    await this.assertNoConflict(room.id, start, end);

    const reservation = await this.prisma.reservation.create({
      data: {
        roomId: dto.roomId,
        userId,
        title: dto.title,
        description: dto.description,
        startDateTime: start,
        endDateTime: end,
        participants: dto.participants,
        notes: dto.notes,
        status: ReservationStatus.PENDING,
        history: {
          create: {
            action: 'CREATED',
            performedById: userId,
            comments: 'Reservation request created',
          },
        },
      },
      include: this.include(),
    });

    await this.audit.log({
      userId,
      action: 'CREATE_RESERVATION',
      entityType: 'Reservation',
      entityId: reservation.id,
      details: reservation.title,
    });

    const organizer = reservation.user;
    const fullName = `${organizer.firstName} ${organizer.lastName}`;
    const date = this.formatDate(start);
    const timeRange = this.formatTimeRange(start, end);

    const emails: SentEmailResult[] = [];

    emails.push(
      await this.email.reservationEmail({
        to: organizer.email,
        fullName,
        subject: `Kërkesë rezervimi / Reservation request — ${room.name}`,
        roomName: room.name,
        title: dto.title,
        date,
        timeRange,
        participants: dto.participants,
        statusLineSq:
          'Kërkesa juaj është dërguar me sukses dhe është në pritje të aprovimit nga administratori.',
        statusLineEn:
          'Your reservation request was submitted successfully and is pending administrator approval.',
      }),
    );

    emails.push(
      ...(await this.notifyAdmins({
        subject: `Rezervim i ri në pritje — ${room.name}`,
        fullName,
        organizerEmail: organizer.email,
        title: dto.title,
        roomName: room.name,
        date,
        timeRange,
        participants: dto.participants,
      })),
    );

    return { ...reservation, emails };
  }

  async update(id: string, userId: string, role: Role, dto: UpdateReservationDto) {
    const existing = await this.getOrThrow(id);
    if (role !== Role.ADMIN && existing.userId !== userId) {
      throw new ForbiddenException();
    }
    const editable: ReservationStatus[] = [
      ReservationStatus.PENDING,
      ReservationStatus.APPROVED,
    ];
    if (role !== Role.ADMIN && !editable.includes(existing.status)) {
      throw new BadRequestException('Reservation cannot be edited');
    }

    const start = new Date(dto.startDateTime ?? existing.startDateTime);
    const end = new Date(dto.endDateTime ?? existing.endDateTime);
    this.assertTimeRange(start, end);

    const roomId = dto.roomId ?? existing.roomId;
    const room = await this.prisma.room.findUniqueOrThrow({ where: { id: roomId } });
    const participants = dto.participants ?? existing.participants;
    if (room.capacity && participants > room.capacity) {
      throw new BadRequestException('Participants exceed room capacity');
    }
    await this.assertNoConflict(roomId, start, end, id);

    const reservation = await this.prisma.reservation.update({
      where: { id },
      data: {
        roomId,
        title: dto.title,
        description: dto.description,
        startDateTime: start,
        endDateTime: end,
        participants,
        notes: dto.notes,
        status:
          role === Role.ADMIN
            ? existing.status
            : ReservationStatus.PENDING,
        history: {
          create: {
            action: 'UPDATED',
            performedById: userId,
          },
        },
      },
      include: this.include(),
    });

    await this.audit.log({
      userId,
      action: 'UPDATE_RESERVATION',
      entityType: 'Reservation',
      entityId: id,
    });

    return reservation;
  }

  async cancel(id: string, userId: string, role: Role) {
    const existing = await this.getOrThrow(id);
    if (role !== Role.ADMIN && existing.userId !== userId) {
      throw new ForbiddenException();
    }
    const closed: ReservationStatus[] = [
      ReservationStatus.CANCELLED,
      ReservationStatus.COMPLETED,
    ];
    if (closed.includes(existing.status)) {
      throw new BadRequestException('Reservation already closed');
    }

    const reservation = await this.prisma.reservation.update({
      where: { id },
      data: {
        status: ReservationStatus.CANCELLED,
        history: {
          create: {
            action: 'CANCELLED',
            performedById: userId,
          },
        },
      },
      include: this.include(),
    });

    await this.audit.log({
      userId,
      action: 'CANCEL_RESERVATION',
      entityType: 'Reservation',
      entityId: id,
    });

    const emails = [
      await this.notifyOrganizer(
        reservation,
        `Anulim i rezervimit / Reservation cancelled — ${reservation.room.name}`,
        'Rezervimi juaj është anuluar.',
        'Your reservation has been cancelled.',
      ),
    ];

    return { ...reservation, emails };
  }

  async approve(id: string, adminId: string) {
    const existing = await this.getOrThrow(id);
    if (existing.status !== ReservationStatus.PENDING) {
      throw new BadRequestException('Only pending reservations can be approved');
    }
    await this.assertNoConflict(
      existing.roomId,
      existing.startDateTime,
      existing.endDateTime,
      id,
    );

    const reservation = await this.prisma.reservation.update({
      where: { id },
      data: {
        status: ReservationStatus.APPROVED,
        approvedById: adminId,
        approvedDate: new Date(),
        history: {
          create: {
            action: 'APPROVED',
            performedById: adminId,
          },
        },
      },
      include: this.include(),
    });

    await this.audit.log({
      userId: adminId,
      action: 'APPROVE_RESERVATION',
      entityType: 'Reservation',
      entityId: id,
    });

    const emails = [
      await this.notifyOrganizer(
        reservation,
        `Konfirmim i rezervimit të sallës ${reservation.room.name}`,
        'Rezervimi juaj është aprovuar me sukses.',
        'Your reservation has been approved successfully.',
      ),
    ];

    return { ...reservation, emails };
  }

  async reject(id: string, adminId: string, reason?: string) {
    const existing = await this.getOrThrow(id);
    if (existing.status !== ReservationStatus.PENDING) {
      throw new BadRequestException('Only pending reservations can be rejected');
    }

    const reservation = await this.prisma.reservation.update({
      where: { id },
      data: {
        status: ReservationStatus.REJECTED,
        approvedById: adminId,
        approvedDate: new Date(),
        rejectionReason: reason,
        history: {
          create: {
            action: 'REJECTED',
            performedById: adminId,
            comments: reason,
          },
        },
      },
      include: this.include(),
    });

    await this.audit.log({
      userId: adminId,
      action: 'REJECT_RESERVATION',
      entityType: 'Reservation',
      entityId: id,
      details: reason,
    });

    const emails = [
      await this.notifyOrganizer(
        reservation,
        `Refuzim i rezervimit / Reservation rejected — ${reservation.room.name}`,
        `Rezervimi juaj është refuzuar.${reason ? ` Arsyeja: ${reason}` : ''}`,
        `Your reservation has been rejected.${reason ? ` Reason: ${reason}` : ''}`,
      ),
    ];

    return { ...reservation, emails };
  }

  findMine(userId: string) {
    return this.prisma.reservation.findMany({
      where: { userId },
      include: this.include(),
      orderBy: { startDateTime: 'desc' },
    });
  }

  findAll(status?: ReservationStatus) {
    return this.prisma.reservation.findMany({
      where: status ? { status } : undefined,
      include: this.include(),
      orderBy: { startDateTime: 'desc' },
    });
  }

  calendar(from: string, to: string, roomId?: string) {
    return this.prisma.reservation.findMany({
      where: {
        roomId,
        status: {
          in: [
            ReservationStatus.PENDING,
            ReservationStatus.APPROVED,
            ReservationStatus.COMPLETED,
          ],
        },
        startDateTime: { lt: new Date(to) },
        endDateTime: { gt: new Date(from) },
      },
      include: this.include(),
      orderBy: { startDateTime: 'asc' },
    });
  }

  async dashboard() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    const monthStart = new Date(startOfDay.getFullYear(), startOfDay.getMonth(), 1);
    const monthEnd = new Date(
      startOfDay.getFullYear(),
      startOfDay.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );

    const rooms = await this.prisma.room.findMany({ where: { isActive: true } });
    const todayApproved = await this.prisma.reservation.findMany({
      where: {
        status: ReservationStatus.APPROVED,
        startDateTime: { lte: endOfDay },
        endDateTime: { gte: startOfDay },
      },
      include: this.include(),
      orderBy: { startDateTime: 'asc' },
    });

    const busyRoomIds = new Set(todayApproved.map((r) => r.roomId));
    const freeRoomsToday = rooms.filter((r) => !busyRoomIds.has(r.id));

    const pending = await this.prisma.reservation.findMany({
      where: { status: ReservationStatus.PENDING },
      include: this.include(),
      orderBy: { createdAt: 'asc' },
      take: 10,
    });

    const upcoming = await this.prisma.reservation.findMany({
      where: {
        status: ReservationStatus.APPROVED,
        startDateTime: { gt: endOfDay },
      },
      include: this.include(),
      orderBy: { startDateTime: 'asc' },
      take: 10,
    });

    const monthly = await this.prisma.reservation.findMany({
      where: {
        status: { in: [ReservationStatus.APPROVED, ReservationStatus.COMPLETED] },
        startDateTime: { gte: monthStart, lte: monthEnd },
      },
      select: {
        roomId: true,
        startDateTime: true,
        endDateTime: true,
      },
    });

    const utilization = rooms.map((room) => {
      const roomBookings = monthly.filter((m) => m.roomId === room.id);
      const usedMinutes = roomBookings.reduce((sum, b) => {
        return (
          sum +
          Math.max(
            0,
            (b.endDateTime.getTime() - b.startDateTime.getTime()) / 60000,
          )
        );
      }, 0);
      const availableMinutes = 22 * 10 * 60; // approx working days * hours
      return {
        roomId: room.id,
        roomName: room.name,
        color: room.color,
        bookings: roomBookings.length,
        utilizationPercent: Math.min(
          100,
          Math.round((usedMinutes / availableMinutes) * 100),
        ),
      };
    });

    return {
      freeRoomsToday,
      todaysMeetings: todayApproved,
      pendingApprovals: pending,
      upcoming,
      monthlyStats: {
        totalApproved: monthly.length,
        utilization,
      },
    };
  }

  private include() {
    return {
      room: true,
      user: {
        select: {
          id: true,
          adUsername: true,
          firstName: true,
          lastName: true,
          email: true,
          department: true,
        },
      },
      approvedBy: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          adUsername: true,
        },
      },
      history: {
        orderBy: { createdAt: 'desc' as const },
        include: {
          performedBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              adUsername: true,
            },
          },
        },
      },
    };
  }

  private async getOrThrow(id: string) {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!reservation) throw new NotFoundException('Reservation not found');
    return reservation;
  }

  private assertTimeRange(start: Date, end: Date) {
    if (!(start < end)) {
      throw new BadRequestException('End time must be after start time');
    }
    if (start.getTime() < Date.now() - 60_000) {
      throw new BadRequestException('Cannot book in the past');
    }
  }

  private async assertNoConflict(
    roomId: string,
    start: Date,
    end: Date,
    excludeId?: string,
  ) {
    const conflict = await this.prisma.reservation.findFirst({
      where: {
        roomId,
        id: excludeId ? { not: excludeId } : undefined,
        status: {
          in: [ReservationStatus.PENDING, ReservationStatus.APPROVED],
        },
        startDateTime: { lt: end },
        endDateTime: { gt: start },
      },
    });
    if (conflict) {
      throw new BadRequestException(
        'Room is already reserved for the selected time (conflict)',
      );
    }
  }

  private formatDate(d: Date) {
    return d.toLocaleDateString('sq-AL');
  }

  private formatTimeRange(start: Date, end: Date) {
    const fmt = (d: Date) =>
      d.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
    return `${fmt(start)}–${fmt(end)}`;
  }

  private async notifyOrganizer(
    reservation: {
      title: string;
      user: { firstName: string; lastName: string; email: string };
      room: { name: string };
      startDateTime: Date;
      endDateTime: Date;
      participants: number;
    },
    subject: string,
    statusLineSq: string,
    statusLineEn: string,
  ): Promise<SentEmailResult> {
    const fullName = `${reservation.user.firstName} ${reservation.user.lastName}`;
    return this.email.reservationEmail({
      to: reservation.user.email,
      fullName,
      subject,
      roomName: reservation.room.name,
      title: reservation.title,
      date: this.formatDate(reservation.startDateTime),
      timeRange: this.formatTimeRange(
        reservation.startDateTime,
        reservation.endDateTime,
      ),
      participants: reservation.participants,
      statusLineSq,
      statusLineEn,
    });
  }

  private async notifyAdmins(params: {
    subject: string;
    fullName: string;
    organizerEmail: string;
    title: string;
    roomName: string;
    date: string;
    timeRange: string;
    participants: number;
  }): Promise<SentEmailResult[]> {
    const admins = await this.prisma.user.findMany({
      where: { role: Role.ADMIN, isActive: true },
      select: { email: true },
    });
    const configured = this.config.get<string>('ADMIN_NOTIFY_EMAIL')?.trim();
    const recipients = [
      ...new Set(
        [...admins.map((a) => a.email), configured].filter(Boolean) as string[],
      ),
    ];

    return Promise.all(
      recipients.map((to) =>
        this.email.reservationEmail({
          to,
          fullName: 'Administrator',
          subject: params.subject,
          roomName: params.roomName,
          title: params.title,
          date: params.date,
          timeRange: params.timeRange,
          participants: params.participants,
          statusLineSq: `Kërkesë e re nga ${params.fullName} (${params.organizerEmail}). Ju lutemi miratoni ose refuzoni në panelin e administratorit.`,
          statusLineEn: `New request from ${params.fullName} (${params.organizerEmail}). Please approve or reject it in the admin panel.`,
        }),
      ),
    );
  }
}

