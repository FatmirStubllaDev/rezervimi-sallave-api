import { BadRequestException } from '@nestjs/common';
import { ReservationsService } from './reservations.service';

describe('ReservationsService', () => {
  const prisma = {
    room: { findUnique: jest.fn() },
    reservation: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  const audit = { log: jest.fn() };
  const email = {
    reservationEmail: jest.fn(),
    send: jest.fn(),
  };
  const config = { get: jest.fn().mockReturnValue('admin@test.local') };

  let service: ReservationsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReservationsService(
      prisma as never,
      audit as never,
      email as never,
      config as never,
    );
  });

  it('rejects overlapping bookings', async () => {
    const start = new Date();
    start.setDate(start.getDate() + 1);
    start.setHours(10, 0, 0, 0);
    const end = new Date(start);
    end.setHours(11, 0, 0, 0);

    prisma.room.findUnique.mockResolvedValue({
      id: 'r1',
      name: 'P31',
      isActive: true,
      capacity: 30,
      availableFrom: '00:00',
      availableTo: '23:59',
    });
    prisma.reservation.findFirst.mockResolvedValue({ id: 'existing' });

    await expect(
      service.create('u1', {
        roomId: 'r1',
        title: 'Meeting',
        startDateTime: start.toISOString(),
        endDateTime: end.toISOString(),
        participants: 10,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
