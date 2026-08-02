import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { LoginDto } from './dto/auth.dto';

/**
 * Auth mirrors institutional AD login.
 * Production can swap password check for LDAP/Windows Authentication.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Access denied');
    }

    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const safe = this.toSafeUser(user);
    await this.audit.log({
      userId: user.id,
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
    });

    return {
      user: safe,
      accessToken: this.jwt.sign({
        sub: user.id,
        email: user.email,
        role: user.role,
        adUsername: user.adUsername,
      }),
    };
  }

  private toSafeUser(user: {
    id: string;
    adUsername: string;
    firstName: string;
    lastName: string;
    email: string;
    department: string;
    position: string | null;
    role: string;
  }) {
    return {
      id: user.id,
      adUsername: user.adUsername,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: `${user.firstName} ${user.lastName}`,
      email: user.email,
      department: user.department,
      position: user.position,
      role: user.role,
    };
  }
}
