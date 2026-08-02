import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const password = await bcrypt.hash('password123', 10);

  const users = [
    {
      adUsername: 'admin.mrrs',
      firstName: 'Admin',
      lastName: 'MRRS',
      email: 'hyssi@msn.com',
      department: 'IT',
      position: 'System Administrator',
      role: Role.ADMIN,
    },
    {
      adUsername: 'emri.mbiemri',
      firstName: 'Emri',
      lastName: 'Mbiemri',
      email: 'hyssi@msn.com',
      department: 'Finance',
      position: 'Officer',
      role: Role.USER,
    },
    {
      adUsername: 'ana.kola',
      firstName: 'Ana',
      lastName: 'Kola',
      email: 'ana.kola@outlook.com',
      department: 'Legal',
      position: 'Advisor',
      role: Role.USER,
    },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { adUsername: u.adUsername },
      update: {
        email: u.email,
        firstName: u.firstName,
        lastName: u.lastName,
        department: u.department,
        position: u.position,
        role: u.role,
        password,
        isActive: true,
      },
      create: {
        ...u,
        password,
      },
    });
  }

  const rooms = [
    {
      name: 'P31',
      description: 'Salla e Mbledhjeve të Qeverisë',
      capacity: 30,
      translationEquipment: true,
      audioEquipment: true,
      color: '#1d4ed8',
    },
    {
      name: 'P35',
      description: 'Sallë për Takime',
      capacity: 50,
      translationEquipment: true,
      audioEquipment: true,
      color: '#059669',
    },
    {
      name: 'P34',
      description: 'Sallë për Takime',
      capacity: 20,
      translationEquipment: true,
      audioEquipment: true,
      color: '#d97706',
    },
    {
      name: 'P32',
      description: 'Sallë e Konferencave për Media',
      capacity: null,
      translationEquipment: true,
      audioEquipment: true,
      color: '#0e7490',
    },
    {
      name: 'P38',
      description: 'Sallë për Takime',
      capacity: null,
      translationEquipment: true,
      audioEquipment: true,
      color: '#475569',
    },
    {
      name: 'Ballkoni i Hapur',
      description:
        'Hapësirë për takime në ambient të hapur (vetëm në kushte të favorshme atmosferike)',
      capacity: null,
      translationEquipment: false,
      audioEquipment: false,
      color: '#9a3412',
    },
  ];

  for (const room of rooms) {
    await prisma.room.upsert({
      where: { name: room.name },
      update: {
        ...room,
        availableFrom: '00:00',
        availableTo: '23:59',
      },
      create: {
        ...room,
        availableFrom: '00:00',
        availableTo: '23:59',
      },
    });
  }

  // Ensure every hall is bookable 24/7
  await prisma.room.updateMany({
    data: { availableFrom: '00:00', availableTo: '23:59' },
  });

  await prisma.allowedAdGroup.upsert({
    where: { groupName: 'MRRS-Users' },
    update: {},
    create: {
      groupName: 'MRRS-Users',
      description: 'Authorized Active Directory / Microsoft Entra ID group',
    },
  });

  await prisma.allowedAdGroup.upsert({
    where: { groupName: 'MRRS-Admins' },
    update: {},
    create: {
      groupName: 'MRRS-Admins',
      description: 'Microsoft Entra ID group for MRRS administrators',
    },
  });

  console.log('MRRS seed complete');
  console.log({
    admin: 'hyssi@msn.com',
    user: 'hyssi@msn.com',
    password: 'password123',
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
