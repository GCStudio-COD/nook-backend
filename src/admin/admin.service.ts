import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RoomStatus, AdmissionStatus, ServiceStatus, PaymentStatus, PaymentType, BookingStatus, UrgencyLevel, RoomType } from '@prisma/client';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get comprehensive dashboard metrics & real-time operational feeds for Hostel ERP Admin
   */
  async getDashboardSummary() {
    // 1. Fetch Rooms & Compute Bed Occupancy
    const rooms = await this.prisma.room.findMany();
    const totalRooms = rooms.length;
    const totalCapacity = rooms.reduce((acc, r) => acc + (r.capacity || 0), 0);
    const occupiedBeds = rooms.reduce((acc, r) => acc + (r.occupiedBeds || 0), 0);
    const vacantBeds = Math.max(0, totalCapacity - occupiedBeds);
    const vacantRooms = rooms.filter(
      (r) => r.capacity > r.occupiedBeds && r.status === RoomStatus.AVAILABLE,
    ).length;
    const underMaintenanceRooms = rooms.filter((r) => r.status === RoomStatus.UNDER_MAINTENANCE).length;
    const occupancyRate = totalCapacity > 0 ? Math.round((occupiedBeds / totalCapacity) * 100) : 0;

    // 2. Fetch Admissions Pipeline Counts
    const admissions = await this.prisma.admission.findMany();
    const totalAdmissions = admissions.length;
    const pendingAdmissions = admissions.filter((a) => a.status === AdmissionStatus.PENDING).length;
    const approvedAdmissions = admissions.filter((a) => a.status === AdmissionStatus.APPROVED).length;
    const admittedResidents = admissions.filter((a) => a.status === AdmissionStatus.ADMITTED).length;
    const rejectedAdmissions = admissions.filter((a) => a.status === AdmissionStatus.REJECTED).length;

    // 3. Fetch Payments & Financial Overview
    const payments = await this.prisma.payment.findMany();
    const successfulPayments = payments.filter((p) => p.status === PaymentStatus.SUCCESS);
    const totalRevenue = successfulPayments.reduce((acc, p) => acc + (p.amount || 0), 0);
    const totalTransactions = successfulPayments.length;

    const revenueByType = {
      ROOM_RENT: successfulPayments.filter((p) => p.paymentType === 'ROOM_RENT').reduce((sum, p) => sum + p.amount, 0),
      MESS_FEE: successfulPayments.filter((p) => p.paymentType === 'MESS_FEE').reduce((sum, p) => sum + p.amount, 0),
      ADMISSION_FEE: successfulPayments.filter((p) => p.paymentType === 'ADMISSION_FEE').reduce((sum, p) => sum + p.amount, 0),
      SECURITY_DEPOSIT: successfulPayments.filter((p) => p.paymentType === 'SECURITY_DEPOSIT').reduce((sum, p) => sum + p.amount, 0),
      SERVICE_CHARGE: successfulPayments.filter((p) => p.paymentType === 'SERVICE_CHARGE').reduce((sum, p) => sum + p.amount, 0),
    };

    // 4. Fetch Service & Maintenance Tickets
    const services = await this.prisma.serviceRequest.findMany();
    const totalServiceTickets = services.length;
    const pendingServiceTickets = services.filter((s) => s.status === ServiceStatus.REQUESTED).length;
    const inProgressServiceTickets = services.filter(
      (s) => s.status === ServiceStatus.IN_PROGRESS || s.status === ServiceStatus.ASSIGNED,
    ).length;
    const completedServiceTickets = services.filter((s) => s.status === ServiceStatus.COMPLETED).length;
    const emergencyTickets = services.filter(
      (s) => s.urgency === UrgencyLevel.EMERGENCY && s.status !== ServiceStatus.COMPLETED,
    ).length;

    // 5. Recent Activity Feeds (Latest 5 items per category)
    const recentAdmissions = await this.prisma.admission.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    const recentServices = await this.prisma.serviceRequest.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    const recentBookings = await this.prisma.booking.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        room: { select: { roomNumber: true, type: true } },
      },
      take: 5,
    });

    const recentPayments = await this.prisma.payment.findMany({
      orderBy: { paidAt: 'desc' },
      take: 5,
    });

    return {
      kpi: {
        occupancy: {
          totalRooms,
          totalCapacity,
          occupiedBeds,
          vacantBeds,
          vacantRooms,
          underMaintenanceRooms,
          occupancyRate,
        },
        admissions: {
          total: totalAdmissions,
          pending: pendingAdmissions,
          approved: approvedAdmissions,
          admitted: admittedResidents,
          rejected: rejectedAdmissions,
        },
        financials: {
          totalRevenue,
          totalTransactions,
          revenueByType,
        },
        maintenance: {
          total: totalServiceTickets,
          pending: pendingServiceTickets,
          inProgress: inProgressServiceTickets,
          completed: completedServiceTickets,
          emergency: emergencyTickets,
        },
      },
      feeds: {
        recentAdmissions,
        recentServices,
        recentBookings,
        recentPayments,
      },
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Deep breakdown of room occupancy by floor and room type
   */
  async getOccupancyBreakdown() {
    const rooms = await this.prisma.room.findMany();

    const floorMap: Record<number, { totalBeds: number; occupiedBeds: number; vacantBeds: number; rooms: number }> = {};
    const typeMap: Record<string, { totalBeds: number; occupiedBeds: number; vacantBeds: number; rooms: number }> = {};

    rooms.forEach((r) => {
      // Floor distribution
      if (!floorMap[r.floor]) {
        floorMap[r.floor] = { totalBeds: 0, occupiedBeds: 0, vacantBeds: 0, rooms: 0 };
      }
      floorMap[r.floor].rooms += 1;
      floorMap[r.floor].totalBeds += r.capacity;
      floorMap[r.floor].occupiedBeds += r.occupiedBeds;
      floorMap[r.floor].vacantBeds += Math.max(0, r.capacity - r.occupiedBeds);

      // Type distribution
      if (!typeMap[r.type]) {
        typeMap[r.type] = { totalBeds: 0, occupiedBeds: 0, vacantBeds: 0, rooms: 0 };
      }
      typeMap[r.type].rooms += 1;
      typeMap[r.type].totalBeds += r.capacity;
      typeMap[r.type].occupiedBeds += r.occupiedBeds;
      typeMap[r.type].vacantBeds += Math.max(0, r.capacity - r.occupiedBeds);
    });

    return {
      byFloor: Object.keys(floorMap).map((f) => ({
        floor: Number(f),
        ...floorMap[Number(f)],
        occupancyRate: floorMap[Number(f)].totalBeds > 0
          ? Math.round((floorMap[Number(f)].occupiedBeds / floorMap[Number(f)].totalBeds) * 100)
          : 0,
      })),
      byType: Object.keys(typeMap).map((t) => ({
        type: t,
        ...typeMap[t],
        occupancyRate: typeMap[t].totalBeds > 0
          ? Math.round((typeMap[t].occupiedBeds / typeMap[t].totalBeds) * 100)
          : 0,
      })),
    };
  }

  /**
   * Financial analytics and payment method distribution
   */
  async getFinancialAnalytics() {
    const payments = await this.prisma.payment.findMany({
      where: { status: PaymentStatus.SUCCESS },
      orderBy: { paidAt: 'desc' },
    });

    const totalCollected = payments.reduce((sum, p) => sum + p.amount, 0);

    // Method breakdown (UPI, NetBanking, Card, Cash)
    const byMethod: Record<string, number> = {};
    payments.forEach((p) => {
      byMethod[p.paymentMethod] = (byMethod[p.paymentMethod] || 0) + p.amount;
    });

    return {
      totalCollected,
      totalCount: payments.length,
      byMethod,
      recentTransactions: payments.slice(0, 10),
    };
  }

  /**
   * Unified directory of all hostel residents with room, campus, and fee payment status
   */
  async getAllResidents() {
    const [bookings, admissions, payments, openServices] = await Promise.all([
      this.prisma.booking.findMany({
        where: { status: { not: 'CANCELLED' } },
        include: {
          room: { include: { hostel: true } },
          payments: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.admission.findMany({
        where: { status: AdmissionStatus.ADMITTED },
        include: {
          assignedRoom: { include: { hostel: true } },
        },
        orderBy: { admittedAt: 'desc' },
      }),
      this.prisma.payment.findMany({
        orderBy: { paidAt: 'desc' },
      }),
      this.prisma.serviceRequest.findMany({
        where: { status: { in: [ServiceStatus.REQUESTED, ServiceStatus.ASSIGNED, ServiceStatus.IN_PROGRESS] } },
      }),
    ]);

    const admByEmail = new Map<string, any>();
    const admByName = new Map<string, any>();
    for (const adm of admissions) {
      if (adm.email) admByEmail.set(adm.email.toLowerCase(), adm);
      if (adm.fullName) admByName.set(adm.fullName.toLowerCase(), adm);
    }

    const resolveFeeState = (residentEmail?: string, residentName?: string, linkedPayments: any[] = []) => {
      const emailKey = (residentEmail || '').toLowerCase();
      const nameKey = (residentName || '').toLowerCase();
      const seenIds = new Set(linkedPayments.map((p) => p.id));
      const matched = [
        ...linkedPayments,
        ...payments.filter(
          (p) =>
            !seenIds.has(p.id) &&
            ((emailKey && (p.payerEmail || '').toLowerCase() === emailKey) ||
              (nameKey && (p.payerName || '').toLowerCase() === nameKey)),
        ),
      ];

      const paidRecords = matched.filter((p) => p.status === PaymentStatus.SUCCESS);
      const pendingRecords = matched.filter((p) => p.status === PaymentStatus.PENDING);
      const failedRecords = matched.filter((p) => p.status === PaymentStatus.FAILED);

      const totalPaid = paidRecords.reduce((sum, p) => sum + (p.amount || 0), 0);
      const pendingAmount = [...pendingRecords, ...failedRecords].reduce((sum, p) => sum + (p.amount || 0), 0);

      let feeStatus: 'PAID' | 'PENDING' | 'FAILED' | 'UNPAID' = 'UNPAID';
      if (pendingRecords.length > 0) feeStatus = 'PENDING';
      else if (failedRecords.length > 0) feeStatus = 'FAILED';
      else if (paidRecords.length > 0) feeStatus = 'PAID';

      return { feeStatus, totalPaid, pendingAmount };
    };

    const countOpenComplaints = (residentName?: string, roomNumber?: string) => {
      const nameKey = (residentName || '').toLowerCase();
      const roomKey = (roomNumber || '').toLowerCase();
      return openServices.filter(
        (s) =>
          (nameKey && (s.residentName || '').toLowerCase() === nameKey) ||
          (roomKey && (s.roomNumber || '').toLowerCase() === roomKey),
      ).length;
    };

    const residents: any[] = [];
    const seenKeys = new Set<string>();

    for (const b of bookings) {
      const emailKey = (b.residentEmail || '').toLowerCase();
      const nameKey = (b.residentName || '').toLowerCase();
      if (emailKey) seenKeys.add(emailKey);
      if (nameKey) seenKeys.add(nameKey);

      const adm = admByEmail.get(emailKey) || admByName.get(nameKey);
      const fee = resolveFeeState(b.residentEmail, b.residentName, b.payments || []);
      const roomNumber = b.room?.roomNumber;

      residents.push({
        id: b.id,
        bookingId: b.id,
        bookingNumber: b.bookingNumber,
        admissionId: adm?.id || null,
        fullName: b.residentName,
        email: b.residentEmail,
        phone: b.residentPhone,
        gender: adm?.gender || null,
        collegeOrWork: adm?.collegeOrWork || null,
        guardianName: adm?.guardianName || null,
        guardianPhone: adm?.guardianPhone || null,
        address: adm?.address || null,
        idProofType: adm?.idProofType || null,
        idProofNumber: adm?.idProofNumber || null,
        hostelId: b.room?.hostel?.id || null,
        hostelName: b.room?.hostel?.name || 'Nook Living',
        roomId: b.room?.id || null,
        roomNumber: roomNumber || null,
        floor: b.room?.floor ?? null,
        wing: b.room?.wing || null,
        roomType: b.room?.type || null,
        sharing: b.room?.sharing || null,
        checkInDate: b.checkInDate,
        tenureMonths: b.tenureMonths,
        monthlyRent: b.monthlyRent,
        securityDeposit: b.securityDeposit,
        feeStatus: fee.feeStatus,
        totalPaid: fee.totalPaid,
        pendingAmount: fee.pendingAmount || (fee.feeStatus === 'UNPAID' ? b.monthlyRent : 0),
        openComplaints: countOpenComplaints(b.residentName, roomNumber),
      });
    }

    // Include admitted students who don't have a booking row yet
    for (const adm of admissions) {
      const emailKey = (adm.email || '').toLowerCase();
      const nameKey = (adm.fullName || '').toLowerCase();
      if ((emailKey && seenKeys.has(emailKey)) || (nameKey && seenKeys.has(nameKey))) continue;

      const fee = resolveFeeState(adm.email, adm.fullName, []);
      const room = adm.assignedRoom;

      residents.push({
        id: adm.id,
        bookingId: null,
        bookingNumber: null,
        admissionId: adm.id,
        fullName: adm.fullName,
        email: adm.email,
        phone: adm.phone,
        gender: adm.gender,
        collegeOrWork: adm.collegeOrWork,
        guardianName: adm.guardianName,
        guardianPhone: adm.guardianPhone,
        address: adm.address,
        idProofType: adm.idProofType,
        idProofNumber: adm.idProofNumber,
        hostelId: room?.hostel?.id || null,
        hostelName: room?.hostel?.name || 'Nook Living',
        roomId: room?.id || null,
        roomNumber: room?.roomNumber || null,
        floor: room?.floor ?? null,
        wing: room?.wing || null,
        roomType: room?.type || adm.roomTypePreference,
        sharing: room?.sharing || null,
        checkInDate: adm.admittedAt || adm.createdAt,
        tenureMonths: 1,
        monthlyRent: room?.priceMonthly || 0,
        securityDeposit: room?.securityDeposit || 0,
        feeStatus: fee.feeStatus,
        totalPaid: fee.totalPaid,
        pendingAmount: fee.pendingAmount || (fee.feeStatus === 'UNPAID' ? room?.priceMonthly || 0 : 0),
        openComplaints: countOpenComplaints(adm.fullName, room?.roomNumber),
      });
    }

    const paidCount = residents.filter((r) => r.feeStatus === 'PAID').length;
    const unpaidCount = residents.length - paidCount;
    const totalMonthlyRent = residents.reduce((sum, r) => sum + (r.monthlyRent || 0), 0);
    const activeHostelsCount = new Set(residents.map((r) => r.hostelName).filter(Boolean)).size;

    return {
      residents,
      summary: {
        totalResidents: residents.length,
        paidCount,
        unpaidCount,
        totalMonthlyRent,
        activeHostelsCount,
      },
    };
  }

  /**
   * Create a new resident directly with name, phone, email, parent phone, and optional room assignment
   */
  async createResident(data: {
    fullName?: string;
    phone?: string;
    email?: string;
    guardianPhone?: string;
    roomId?: string;
    feeStatus?: 'PAID' | 'UNPAID';
    paymentMethod?: string;
  }) {
    const fullName = (data.fullName || '').trim();
    const phone = (data.phone || '').trim();
    const email = (data.email || '').trim();
    const guardianPhone = (data.guardianPhone || '').trim();

    if (!fullName || !phone || !email || !guardianPhone) {
      throw new BadRequestException('Resident name, phone number, email, and parent phone number are required.');
    }

    const roomId = data.roomId?.trim() || undefined;
    let targetRoom: any = null;

    if (roomId) {
      targetRoom = await this.prisma.room.findUnique({ where: { id: roomId } });
      if (!targetRoom) {
        throw new NotFoundException('Selected room was not found.');
      }
      if (targetRoom.occupiedBeds >= targetRoom.capacity) {
        throw new BadRequestException(`Room ${targetRoom.roomNumber} has no vacant beds available.`);
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const admission = await tx.admission.create({
        data: {
          fullName,
          email,
          phone,
          gender: 'Not specified',
          guardianName: 'Parent / Guardian',
          guardianPhone,
          address: 'Provided on onboarding',
          idProofType: 'Pending',
          idProofNumber: 'Pending',
          roomTypePreference: targetRoom ? targetRoom.type : RoomType.SINGLE,
          status: AdmissionStatus.ADMITTED,
          assignedRoomId: targetRoom ? targetRoom.id : null,
          notes: 'Added directly via All Residents directory',
          admittedAt: new Date(),
        },
      });

      let booking: any = null;
      if (targetRoom) {
        const bookingNumber = `NL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        booking = await tx.booking.create({
          data: {
            bookingNumber,
            residentName: fullName,
            residentEmail: email,
            residentPhone: phone,
            roomId: targetRoom.id,
            checkInDate: new Date(),
            tenureMonths: 6,
            monthlyRent: targetRoom.priceMonthly,
            securityDeposit: targetRoom.securityDeposit,
            totalAmount: targetRoom.priceMonthly + targetRoom.securityDeposit,
            status: BookingStatus.CONFIRMED,
          },
        });

        const newOccupied = targetRoom.occupiedBeds + 1;
        await tx.room.update({
          where: { id: targetRoom.id },
          data: {
            occupiedBeds: newOccupied,
            status: newOccupied >= targetRoom.capacity ? RoomStatus.FULL : RoomStatus.AVAILABLE,
          },
        });

        if (data.feeStatus === 'PAID') {
          await tx.payment.create({
            data: {
              transactionId: `TXN-NL-${Date.now().toString().slice(-7)}`,
              invoiceNumber: `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
              bookingId: booking.id,
              payerName: fullName,
              payerEmail: email,
              amount: targetRoom.priceMonthly,
              paymentType: PaymentType.ROOM_RENT,
              paymentMethod: data.paymentMethod || 'UPI / Direct',
              status: PaymentStatus.SUCCESS,
            },
          });
        }
      }

      return {
        success: true,
        admission,
        booking,
      };
    });
  }
}
