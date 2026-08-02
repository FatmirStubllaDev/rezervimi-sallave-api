import { Injectable } from '@nestjs/common';
import { ReservationStatus } from '@prisma/client';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(from: string, to: string) {
    const start = new Date(from);
    const end = new Date(to);

    const reservations = await this.prisma.reservation.findMany({
      where: {
        status: {
          in: [
            ReservationStatus.APPROVED,
            ReservationStatus.COMPLETED,
            ReservationStatus.PENDING,
            ReservationStatus.REJECTED,
            ReservationStatus.CANCELLED,
          ],
        },
        startDateTime: { gte: start, lte: end },
      },
      include: {
        room: true,
        user: true,
      },
    });

    const byRoom = new Map<
      string,
      { roomName: string; count: number; hours: number }
    >();
    const byDepartment = new Map<
      string,
      { count: number; users: Map<string, number> }
    >();
    const byUser = new Map<
      string,
      { name: string; count: number; rooms: Map<string, number> }
    >();

    for (const r of reservations) {
      if (
        r.status === ReservationStatus.APPROVED ||
        r.status === ReservationStatus.COMPLETED
      ) {
        const hours =
          (r.endDateTime.getTime() - r.startDateTime.getTime()) / 3600000;
        const roomStat = byRoom.get(r.roomId) ?? {
          roomName: r.room.name,
          count: 0,
          hours: 0,
        };
        roomStat.count += 1;
        roomStat.hours += hours;
        byRoom.set(r.roomId, roomStat);

        const dept = byDepartment.get(r.user.department) ?? {
          count: 0,
          users: new Map(),
        };
        dept.count += 1;
        dept.users.set(
          r.user.adUsername,
          (dept.users.get(r.user.adUsername) ?? 0) + 1,
        );
        byDepartment.set(r.user.department, dept);

        const userKey = r.userId;
        const userStat = byUser.get(userKey) ?? {
          name: `${r.user.firstName} ${r.user.lastName}`,
          count: 0,
          rooms: new Map(),
        };
        userStat.count += 1;
        userStat.rooms.set(
          r.room.name,
          (userStat.rooms.get(r.room.name) ?? 0) + 1,
        );
        byUser.set(userKey, userStat);
      }
    }

    return {
      from,
      to,
      total: reservations.length,
      byRoom: [...byRoom.values()].map((r) => ({
        ...r,
        hours: Math.round(r.hours * 10) / 10,
      })),
      byDepartment: [...byDepartment.entries()].map(([department, v]) => ({
        department,
        count: v.count,
        topUsers: [...v.users.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([username, count]) => ({ username, count })),
      })),
      byUser: [...byUser.values()].map((u) => ({
        name: u.name,
        count: u.count,
        topRooms: [...u.rooms.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([room, count]) => ({ room, count })),
      })),
      reservations: reservations.map((r) => ({
        id: r.id,
        title: r.title,
        room: r.room.name,
        organizer: `${r.user.firstName} ${r.user.lastName}`,
        department: r.user.department,
        startDateTime: r.startDateTime,
        endDateTime: r.endDateTime,
        status: r.status,
        participants: r.participants,
      })),
    };
  }

  async toExcel(from: string, to: string): Promise<Buffer> {
    const data = await this.summary(from, to);
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Reservations');
    sheet.columns = [
      { header: 'Title', key: 'title', width: 32 },
      { header: 'Room', key: 'room', width: 16 },
      { header: 'Organizer', key: 'organizer', width: 24 },
      { header: 'Department', key: 'department', width: 20 },
      { header: 'Start', key: 'startDateTime', width: 22 },
      { header: 'End', key: 'endDateTime', width: 22 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Participants', key: 'participants', width: 14 },
    ];
    data.reservations.forEach((r) => sheet.addRow(r));
    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf);
  }

  async toPdf(from: string, to: string): Promise<Buffer> {
    const data = await this.summary(from, to);
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c as Buffer));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(18).text('MRRS Report', { underline: true });
      doc.moveDown();
      doc.fontSize(11).text(`Period: ${from} → ${to}`);
      doc.text(`Total reservations: ${data.total}`);
      doc.moveDown();
      doc.fontSize(13).text('By room');
      data.byRoom.forEach((r) => {
        doc
          .fontSize(10)
          .text(
            `${r.roomName}: ${r.count} bookings, ${r.hours} hours`,
          );
      });
      doc.moveDown();
      doc.fontSize(13).text('By department');
      data.byDepartment.forEach((d) => {
        doc.fontSize(10).text(`${d.department}: ${d.count}`);
      });
      doc.end();
    });
  }
}
