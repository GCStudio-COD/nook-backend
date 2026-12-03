import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminNotification,
  AssistantAlert,
  AssistantBriefing,
  AssistantQueryResponse,
  NotificationResponse,
  CreateNotificationDto,
} from './notifications.types';

const SERVICE_COMPLAINT_LABELS: Record<string, string> = {
  AC_MAINTENANCE: 'AC repair',
  PLUMBING: 'plumbing repair',
  ELECTRICAL: 'electrical repair',
  ROOM_CLEANING: 'room cleaning',
  DEEP_CLEANING: 'deep cleaning',
  LAUNDRY: 'laundry service',
  PEST_CONTROL: 'pest control',
};

const SEVERITY_ORDER: Record<string, number> = {
  urgent: 0,
  warning: 1,
  info: 2,
};

@Injectable()
export class NotificationsService {
  private readIds: Set<string> = new Set();
  private dismissedIds: Set<string> = new Set();
  private customNotifications: AdminNotification[] = [
    {
      id: 'system-welcome',
      title: 'Nook Living ERP System Online',
      message: 'All campus microservices, database, and telemetry channels are synchronized.',
      category: 'SYSTEM',
      urgency: 'LOW',
      createdAt: new Date().toISOString(),
      isRead: false,
      actionUrl: '/admin',
      actionLabel: 'View Dashboard',
    },
  ];

  constructor(private prisma: PrismaService) {}

  private formatServiceLabel(serviceType: string): string {
    return SERVICE_COMPLAINT_LABELS[serviceType] || serviceType.replace(/_/g, ' ').toLowerCase();
  }

  private async loadPortalSnapshot() {
    const [openServices, payments, confirmedBookings, admissions, rooms] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where: { status: { in: ['REQUESTED', 'ASSIGNED', 'IN_PROGRESS'] } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.payment.findMany({
        include: { booking: { include: { room: true } } },
        orderBy: { paidAt: 'desc' },
      }),
      this.prisma.booking.findMany({
        where: { status: 'CONFIRMED' },
        include: { room: true, payments: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.admission.findMany({
        where: { status: { in: ['PENDING', 'APPROVED'] } },
        include: { assignedRoom: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.room.findMany({
        include: { hostel: true },
      }),
    ]);

    return { openServices, payments, confirmedBookings, admissions, rooms };
  }

  private buildResidentRoomLookup(confirmedBookings: any[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const b of confirmedBookings) {
      const roomNum = b.room?.roomNumber;
      if (!roomNum) continue;
      if (b.residentEmail) map.set(b.residentEmail.toLowerCase(), roomNum);
      if (b.residentName) map.set(b.residentName.toLowerCase(), roomNum);
    }
    return map;
  }

  private collectUnpaidFeeAlerts(
    payments: any[],
    confirmedBookings: any[],
    admissions: any[],
  ): AssistantAlert[] {
    const alerts: AssistantAlert[] = [];
    const residentRoomLookup = this.buildResidentRoomLookup(confirmedBookings);
    const flaggedBookingIds = new Set<string>();
    const flaggedPayers = new Set<string>();

    // 1. Explicit PENDING or FAILED fee records
    for (const pay of payments) {
      if (pay.status !== 'PENDING' && pay.status !== 'FAILED') continue;

      const roomNumber =
        pay.booking?.room?.roomNumber ||
        residentRoomLookup.get((pay.payerEmail || '').toLowerCase()) ||
        residentRoomLookup.get((pay.payerName || '').toLowerCase());

      if (pay.bookingId) flaggedBookingIds.add(pay.bookingId);
      if (pay.payerEmail) flaggedPayers.add(pay.payerEmail.toLowerCase());

      const feeLabel = pay.paymentType.replace(/_/g, ' ').toLowerCase();
      const roomText = roomNumber ? `in Room ${roomNumber}` : '(unassigned room)';
      const isFailed = pay.status === 'FAILED';

      alerts.push({
        id: `unpaid-pay-${pay.id}`,
        type: 'UNPAID_FEE',
        severity: isFailed ? 'urgent' : 'warning',
        title: isFailed
          ? `Payment Failed: ${pay.payerName}${roomNumber ? ` (Room ${roomNumber})` : ''}`
          : `Hostel Fee Pending: ${pay.payerName}${roomNumber ? ` (Room ${roomNumber})` : ''}`,
        botMessage: isFailed
          ? `${pay.payerName} ${roomText} had a FAILED ${feeLabel} payment of ₹${pay.amount.toLocaleString('en-IN')} via ${pay.paymentMethod}.`
          : `${pay.payerName} ${roomText} hasn't paid the ${feeLabel} of ₹${pay.amount.toLocaleString('en-IN')} yet (status: PENDING).`,
        roomNumber,
        residentName: pay.payerName,
        amountDue: pay.amount,
        actionUrl: '/admin/billing',
        actionLabel: 'Check Billing',
        createdAt: (pay.paidAt || pay.createdAt).toISOString(),
      });
    }

    // 2. Confirmed bookings with no SUCCESS payment record at all (missing fee)
    const paidEmails = new Set(
      payments.filter((p) => p.status === 'SUCCESS' && p.payerEmail).map((p) => p.payerEmail.toLowerCase()),
    );

    for (const b of confirmedBookings) {
      if (flaggedBookingIds.has(b.id)) continue;
      const hasBookingSuccess = (b.payments || []).some((p: any) => p.status === 'SUCCESS');
      const hasEmailSuccess = b.residentEmail && paidEmails.has(b.residentEmail.toLowerCase());
      const alreadyFlagged = b.residentEmail && flaggedPayers.has(b.residentEmail.toLowerCase());
      if (hasBookingSuccess || hasEmailSuccess || alreadyFlagged) continue;

      const roomNumber = b.room?.roomNumber;
      alerts.push({
        id: `missing-booking-fee-${b.id}`,
        type: 'UNPAID_FEE',
        severity: 'urgent',
        title: `Missing Hostel Fee: ${b.residentName}${roomNumber ? ` (Room ${roomNumber})` : ''}`,
        botMessage: `Resident ${b.residentName}${roomNumber ? ` in Room ${roomNumber}` : ''} has an active booking (${b.bookingNumber}) with no hostel fee payment recorded (₹${b.monthlyRent.toLocaleString('en-IN')}/mo due).`,
        roomNumber,
        residentName: b.residentName,
        amountDue: b.monthlyRent,
        actionUrl: '/admin/billing',
        actionLabel: 'Collect Fee',
        createdAt: b.createdAt.toISOString(),
      });
    }

    // 3. Approved admissions with no payment record yet
    for (const adm of admissions) {
      if (adm.status !== 'APPROVED') continue;
      const emailKey = (adm.email || '').toLowerCase();
      if (paidEmails.has(emailKey) || flaggedPayers.has(emailKey)) continue;

      const roomNumber = adm.assignedRoom?.roomNumber;
      alerts.push({
        id: `unpaid-admission-${adm.id}`,
        type: 'UNPAID_FEE',
        severity: 'warning',
        title: `Approved Intake Awaiting Fee: ${adm.fullName}`,
        botMessage: `${adm.fullName} was approved for ${adm.roomTypePreference.replace(/_/g, ' ')} but hasn't paid any hostel or admission fee yet.`,
        roomNumber,
        residentName: adm.fullName,
        actionUrl: '/admin/admissions',
        actionLabel: 'Review Intake',
        createdAt: adm.updatedAt.toISOString(),
      });
    }

    return alerts;
  }

  private collectComplaintAlerts(openServices: any[]): AssistantAlert[] {
    return openServices.map((srv) => {
      const label = this.formatServiceLabel(srv.serviceType);
      const isUrgent = srv.urgency === 'EMERGENCY' || srv.urgency === 'HIGH';
      const note = srv.instructions ? ` Note: "${srv.instructions}"` : '';

      return {
        id: `complaint-${srv.id}`,
        type: 'COMPLAINT',
        severity: srv.urgency === 'EMERGENCY' ? 'urgent' : isUrgent ? 'warning' : 'info',
        title: `Room ${srv.roomNumber}: ${label.charAt(0).toUpperCase() + label.slice(1)}`,
        botMessage: `Room ${srv.roomNumber} booked a complaint for ${label} (reported by ${srv.residentName}, status: ${srv.status.replace(/_/g, ' ')}).${note}`,
        roomNumber: srv.roomNumber,
        residentName: srv.residentName,
        actionUrl: '/admin/maintenance',
        actionLabel: 'Dispatch Staff',
        createdAt: srv.createdAt.toISOString(),
      };
    });
  }

  private collectAdmissionAlerts(admissions: any[]): AssistantAlert[] {
    return admissions.map((adm) => ({
      id: `adm-${adm.id}`,
      type: 'ADMISSION',
      severity: adm.status === 'PENDING' ? 'warning' : 'info',
      title: `${adm.status === 'PENDING' ? 'New Application' : 'Approved Intake'}: ${adm.fullName}`,
      botMessage:
        adm.status === 'PENDING'
          ? `${adm.fullName} applied via Resident Portal for a ${adm.roomTypePreference.replace(/_/g, ' ')} room — pending verification.`
          : `${adm.fullName} is approved and waiting for room/bed allocation.`,
      roomNumber: adm.assignedRoom?.roomNumber,
      residentName: adm.fullName,
      actionUrl: '/admin/admissions',
      actionLabel: 'Open Admissions',
      createdAt: adm.createdAt.toISOString(),
    }));
  }

  private collectMaintenanceRoomAlerts(rooms: any[]): AssistantAlert[] {
    return rooms
      .filter((r) => r.status === 'UNDER_MAINTENANCE')
      .map((r) => ({
        id: `maint-room-${r.id}`,
        type: 'MAINTENANCE_ROOM',
        severity: 'info',
        title: `Room ${r.roomNumber} Under Maintenance`,
        botMessage: `Room ${r.roomNumber} (${r.hostel?.name || 'Campus'}) is currently marked UNDER MAINTENANCE and unavailable for allocation.`,
        roomNumber: r.roomNumber,
        actionUrl: '/admin/rooms',
        actionLabel: 'Inspect Room',
        createdAt: r.updatedAt.toISOString(),
      }));
  }

  private sortAlerts(alerts: AssistantAlert[]): AssistantAlert[] {
    return [...alerts].sort((a, b) => {
      const sevDiff = (SEVERITY_ORDER[a.severity] ?? 2) - (SEVERITY_ORDER[b.severity] ?? 2);
      if (sevDiff !== 0) return sevDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  async getAssistantBriefing(): Promise<AssistantBriefing> {
    const { openServices, payments, confirmedBookings, admissions, rooms } = await this.loadPortalSnapshot();

    const complaints = this.collectComplaintAlerts(openServices);
    const unpaid = this.collectUnpaidFeeAlerts(payments, confirmedBookings, admissions);
    const admissionAlerts = this.collectAdmissionAlerts(admissions);
    const maintenanceRooms = this.collectMaintenanceRoomAlerts(rooms);

    const alerts = this.sortAlerts([...complaints, ...unpaid, ...admissionAlerts, ...maintenanceRooms]);

    const totalCapacity = rooms.reduce((sum, r) => sum + (r.capacity || 0), 0);
    const occupiedBeds = rooms.reduce((sum, r) => sum + (r.occupiedBeds || 0), 0);
    const totalRevenue = payments
      .filter((p) => p.status === 'SUCCESS')
      .reduce((sum, p) => sum + (p.amount || 0), 0);

    const parts: string[] = [];
    if (complaints.length > 0) parts.push(`${complaints.length} active resident complaint${complaints.length > 1 ? 's' : ''}`);
    if (unpaid.length > 0) parts.push(`${unpaid.length} unpaid or missing hostel fee${unpaid.length > 1 ? 's' : ''}`);
    if (admissions.length > 0) parts.push(`${admissions.length} admission${admissions.length > 1 ? 's' : ''} needing action`);

    const greeting =
      parts.length > 0
        ? `Hi Admin! From the Resident Portal right now: ${parts.join(', ')}.`
        : `Hi Admin! Everything across Nook Living portals looks clear — no pending complaints or unpaid fees.`;

    return {
      greeting,
      alerts,
      summary: {
        totalAlerts: alerts.length,
        complaintsCount: complaints.length,
        unpaidCount: unpaid.length,
        pendingAdmissionsCount: admissions.length,
        maintenanceRoomsCount: maintenanceRooms.length,
        occupiedBeds,
        totalCapacity,
        totalRevenue,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  async queryAssistant(question: string): Promise<AssistantQueryResponse> {
    const q = (question || '').trim().toLowerCase();
    const briefing = await this.getAssistantBriefing();

    if (!q || /\b(all|summary|overview|status|hello|hi|hey|help|alerts?)\b/.test(q)) {
      return {
        reply: briefing.greeting,
        alerts: briefing.alerts.slice(0, 8),
        generatedAt: briefing.generatedAt,
      };
    }

    // 1. Check if the admin asked about a specific room number (e.g. NLK-202, NLP-101, D-101)
    const roomMatch = q.match(/\b([a-z]{1,5}-?\d{2,4})\b/i);
    if (roomMatch) {
      const target = roomMatch[1].replace(/[^a-z0-9]/gi, '').toLowerCase();
      const matching = briefing.alerts.filter(
        (a) => a.roomNumber && a.roomNumber.replace(/[^a-z0-9]/gi, '').toLowerCase() === target,
      );
      const room = await this.prisma.room.findFirst({
        where: { roomNumber: { contains: roomMatch[1], mode: 'insensitive' } },
        include: { hostel: true, bookings: { where: { status: 'CONFIRMED' } } },
      });

      if (room) {
        const occupants = room.bookings.map((b) => b.residentName).join(', ') || 'No active residents';
        const reply =
          matching.length > 0
            ? `Room ${room.roomNumber} (${room.hostel?.name || 'Campus'}): ${room.occupiedBeds}/${room.capacity} beds occupied (${occupants}). Found ${matching.length} active alert(s):`
            : `Room ${room.roomNumber} (${room.hostel?.name || 'Campus'}): ${room.occupiedBeds}/${room.capacity} beds occupied (${occupants}). No open complaints or unpaid fees for this room.`;
        return { reply, alerts: matching, generatedAt: new Date().toISOString() };
      }
    }

    // 2. Complaints / Repairs (AC, plumbing, electrical, cleaning, laundry)
    if (/\b(ac|repair|complain|complient|complaint|fix|plumb|electric|clean|laundry|pest|maint|issue|ticket)\b/.test(q)) {
      let matches = briefing.alerts.filter((a) => a.type === 'COMPLAINT' || a.type === 'MAINTENANCE_ROOM');
      if (/\b(ac|air\s*condition\w*|cool\w*)\b/.test(q)) {
        const acOnly = matches.filter((a) => /\b(ac|air\s*condition\w*|cool\w*)\b/i.test(`${a.title} ${a.botMessage}`));
        if (acOnly.length > 0) matches = acOnly;
      }
      const reply =
        matches.length > 0
          ? `Found ${matches.length} resident complaint / maintenance alert(s):`
          : 'No open resident complaints or maintenance issues right now.';
      return { reply, alerts: matches, generatedAt: new Date().toISOString() };
    }

    // 3. Unpaid / Missing / Pending / Failed Hostel Fees
    if (/\b(unpaid|missing|pending|fail|fee|fees|pay|paid|rent|due|bill|invoice|dues)\b/.test(q)) {
      const unpaid = briefing.alerts.filter((a) => a.type === 'UNPAID_FEE');
      const totalDue = unpaid.reduce((s, a) => s + (a.amountDue || 0), 0);
      const reply =
        unpaid.length > 0
          ? `${unpaid.length} resident(s) have unpaid, pending, or missing hostel fees (₹${totalDue.toLocaleString('en-IN')} outstanding; ₹${briefing.summary.totalRevenue.toLocaleString('en-IN')} collected so far):`
          : `All confirmed residents are paid up! Total collected: ₹${briefing.summary.totalRevenue.toLocaleString('en-IN')}.`;
      return { reply, alerts: unpaid, generatedAt: new Date().toISOString() };
    }

    // 4. Admissions / New Students
    if (/\b(admis|student|intake|apply|applicant|new)\b/.test(q)) {
      const adm = briefing.alerts.filter((a) => a.type === 'ADMISSION');
      const reply =
        adm.length > 0
          ? `${adm.length} student application(s) are pending review or room allocation:`
          : 'No pending student admissions right now.';
      return { reply, alerts: adm, generatedAt: new Date().toISOString() };
    }

    // 5. Occupancy / Beds / Hostels
    if (/\b(bed|room|occup|vacant|hostel|campus|capacity)\b/.test(q)) {
      const s = briefing.summary;
      const vacant = Math.max(0, s.totalCapacity - s.occupiedBeds);
      return {
        reply: `Across Nook Living campuses: ${s.occupiedBeds}/${s.totalCapacity} beds are occupied (${vacant} vacant), and ${s.maintenanceRoomsCount} room(s) are under maintenance.`,
        alerts: briefing.alerts.filter((a) => a.type === 'MAINTENANCE_ROOM'),
        generatedAt: new Date().toISOString(),
      };
    }

    // 6. Fallback: search alerts by resident name or keyword
    const keywordMatches = briefing.alerts.filter((a) =>
      `${a.title} ${a.botMessage} ${a.residentName || ''} ${a.roomNumber || ''}`.toLowerCase().includes(q),
    );
    if (keywordMatches.length > 0) {
      return {
        reply: `Here is what I found for "${question.trim()}":`,
        alerts: keywordMatches,
        generatedAt: new Date().toISOString(),
      };
    }

    return {
      reply: `I didn't find specific alerts matching "${question.trim()}". Try asking about "AC complaints", "unpaid fees", "pending admissions", "occupancy", or a room number like "NLK-202".`,
      alerts: briefing.alerts.slice(0, 4),
      generatedAt: new Date().toISOString(),
    };
  }

  async getAll(): Promise<NotificationResponse> {
    const list: AdminNotification[] = [];

    try {
      // 1. Pending Admissions
      const pendingAdmissions = await this.prisma.admission.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 6,
      });

      for (const adm of pendingAdmissions) {
        const id = `admission-${adm.id}`;
        if (!this.dismissedIds.has(id)) {
          list.push({
            id,
            title: `New Admission: ${adm.fullName}`,
            message: `Applied for ${adm.roomTypePreference.replace(/_/g, ' ')} room. Contact: ${adm.phone}`,
            category: 'ADMISSION',
            urgency: 'NORMAL',
            createdAt: adm.createdAt.toISOString(),
            isRead: this.readIds.has(id),
            actionUrl: '/admin/admissions',
            actionLabel: 'Review Intake',
          });
        }
      }

      // 2. Open / Emergency Maintenance Requests
      const openServices = await this.prisma.serviceRequest.findMany({
        where: { status: { in: ['REQUESTED', 'IN_PROGRESS'] } },
        orderBy: { createdAt: 'desc' },
        take: 6,
      });

      for (const srv of openServices) {
        const id = `service-${srv.id}`;
        if (!this.dismissedIds.has(id)) {
          const isEmergency = srv.urgency === 'EMERGENCY';
          list.push({
            id,
            title: `${isEmergency ? '🚨 URGENT: ' : '🛠️ '}${srv.serviceType.replace(/_/g, ' ')} in Room ${srv.roomNumber}`,
            message: `Reported by ${srv.residentName} (${srv.residentPhone}): ${srv.instructions || 'Needs technician inspection.'}`,
            category: 'MAINTENANCE',
            urgency: srv.urgency as any,
            createdAt: srv.createdAt.toISOString(),
            isRead: this.readIds.has(id),
            actionUrl: '/admin/maintenance',
            actionLabel: 'Dispatch Staff',
          });
        }
      }

      // 3. Recent Ledger Payments & Missing/Pending Fee Alerts
      const recentPayments = await this.prisma.payment.findMany({
        include: { booking: { include: { room: true } } },
        orderBy: { paidAt: 'desc' },
        take: 10,
      });

      for (const pay of recentPayments) {
        const id = `payment-${pay.id}`;
        if (this.dismissedIds.has(id)) continue;

        const roomTag = pay.booking?.room?.roomNumber ? ` (Room ${pay.booking.room.roomNumber})` : '';
        if (pay.status === 'PENDING' || pay.status === 'FAILED') {
          list.push({
            id,
            title: `${pay.status === 'FAILED' ? '❌ Fee Payment Failed' : '⚠️ Fee Pending'}: ₹${pay.amount.toLocaleString('en-IN')}`,
            message: `${pay.payerName}${roomTag} has not paid ${pay.paymentType.replace(/_/g, ' ')} (${pay.status}).`,
            category: 'PAYMENT',
            urgency: 'HIGH',
            createdAt: pay.paidAt.toISOString(),
            isRead: this.readIds.has(id),
            actionUrl: '/admin/billing',
            actionLabel: 'Check Dues',
          });
        } else {
          list.push({
            id,
            title: `Payment Received: ₹${pay.amount.toLocaleString('en-IN')}`,
            message: `From ${pay.payerName}${roomTag} for ${pay.paymentType.replace(/_/g, ' ')} via ${pay.paymentMethod}.`,
            category: 'PAYMENT',
            urgency: 'LOW',
            createdAt: pay.paidAt.toISOString(),
            isRead: this.readIds.has(id),
            actionUrl: '/admin/billing',
            actionLabel: 'View Receipt',
          });
        }
      }

      // 4. Low Vacancy / Full Room Alerts
      const fullRooms = await this.prisma.room.findMany({
        where: { status: 'FULL' },
        take: 4,
      });

      for (const room of fullRooms) {
        const id = `room-full-${room.id}`;
        if (!this.dismissedIds.has(id)) {
          const wingName = (room as any).wing || 'East';
          list.push({
            id,
            title: `Room ${room.roomNumber} Fully Occupied`,
            message: `All ${room.capacity} beds are occupied in ${wingName} wing (Floor ${room.floor}).`,
            category: 'OCCUPANCY',
            urgency: 'LOW',
            createdAt: room.updatedAt.toISOString(),
            isRead: this.readIds.has(id),
            actionUrl: '/admin/rooms',
            actionLabel: 'Check Room',
          });
        }
      }
    } catch (e) {
      console.error('[NotificationsService] Error fetching database alerts:', e);
    }

    // 5. Append Custom Notifications
    for (const cn of this.customNotifications) {
      if (!this.dismissedIds.has(cn.id)) {
        list.push({
          ...cn,
          isRead: this.readIds.has(cn.id),
        });
      }
    }

    // Sort: EMERGENCY first, then newest first
    list.sort((a, b) => {
      if (a.urgency === 'EMERGENCY' && b.urgency !== 'EMERGENCY') return -1;
      if (b.urgency === 'EMERGENCY' && a.urgency !== 'EMERGENCY') return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const unreadCount = list.filter((n) => !n.isRead).length;

    const summary = {
      admissions: list.filter((n) => n.category === 'ADMISSION').length,
      maintenance: list.filter((n) => n.category === 'MAINTENANCE').length,
      payments: list.filter((n) => n.category === 'PAYMENT').length,
      occupancy: list.filter((n) => n.category === 'OCCUPANCY').length,
      system: list.filter((n) => n.category === 'SYSTEM').length,
    };

    return {
      notifications: list,
      unreadCount,
      summary,
    };
  }

  markAsRead(id: string): { success: boolean; id: string } {
    this.readIds.add(id);
    return { success: true, id };
  }

  markAllAsRead(allIds?: string[]): { success: boolean; count: number } {
    if (allIds && Array.isArray(allIds)) {
      allIds.forEach((id) => this.readIds.add(id));
    }
    return { success: true, count: this.readIds.size };
  }

  dismiss(id: string): { success: boolean; id: string } {
    this.dismissedIds.add(id);
    return { success: true, id };
  }

  clearAll(): { success: boolean } {
    this.customNotifications = [];
    return { success: true };
  }

  create(dto: CreateNotificationDto): AdminNotification {
    const notif: AdminNotification = {
      id: `custom-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      title: dto.title,
      message: dto.message,
      category: dto.category || 'SYSTEM',
      urgency: dto.urgency || 'NORMAL',
      createdAt: new Date().toISOString(),
      isRead: false,
      actionUrl: dto.actionUrl || '/admin',
      actionLabel: dto.actionLabel || 'View Details',
    };
    this.customNotifications.unshift(notif);
    return notif;
  }

  async getStudentNotifications(studentName = 'Marcus Vance', roomNumber = '204') {
    const list: any[] = [];

    try {
      // 1. Service requests for this room or resident
      const requests = await this.prisma.serviceRequest.findMany({
        where: {
          OR: [
            { roomNumber: { contains: roomNumber } },
            { residentName: { contains: studentName } },
          ],
        },
        orderBy: { updatedAt: 'desc' },
        take: 4,
      });

      for (const req of requests) {
        list.push({
          id: `std-service-${req.id}`,
          title: `Maintenance: ${req.serviceType.replace(/_/g, ' ')}`,
          message: `Ticket status is ${req.status}. ${req.assignedStaff ? `Staff: ${req.assignedStaff}.` : 'Pending dispatch.'}`,
          category: 'MAINTENANCE',
          urgency: req.urgency,
          createdAt: req.updatedAt.toISOString(),
          isRead: this.readIds.has(`std-service-${req.id}`),
          targetTab: 'maintenance',
        });
      }

      // 2. Payments for this resident
      const payments = await this.prisma.payment.findMany({
        orderBy: { paidAt: 'desc' },
        take: 3,
      });

      for (const pay of payments) {
        list.push({
          id: `std-payment-${pay.id}`,
          title: `Receipt Reconciled: ₹${pay.amount.toLocaleString('en-IN')}`,
          message: `Verified payment for ${pay.paymentType.replace(/_/g, ' ')} via ${pay.paymentMethod}. Txn: ${pay.transactionId}`,
          category: 'PAYMENT',
          urgency: 'LOW',
          createdAt: pay.paidAt.toISOString(),
          isRead: this.readIds.has(`std-payment-${pay.id}`),
          targetTab: 'fees',
        });
      }
    } catch (e) {
      console.error('[NotificationsService] Error loading student alerts:', e);
    }

    // 3. Campus Notices & Operational Announcements
    const defaultAnnouncements = [
      {
        id: 'std-notice-wifi',
        title: '📶 High-Speed Campus 5G Active',
        message: 'Floor 2 Wi-Fi mesh upgraded. Password available in room overview.',
        category: 'SYSTEM',
        urgency: 'LOW',
        createdAt: new Date(Date.now() - 3600000).toISOString(),
        isRead: this.readIds.has('std-notice-wifi'),
        targetTab: 'room',
      },
      {
        id: 'std-notice-curfew',
        title: '⏰ Evening Gate Curfew at 10:30 PM',
        message: 'Ensure biometric attendance is logged at the security gate before curfew hours.',
        category: 'SYSTEM',
        urgency: 'NORMAL',
        createdAt: new Date(Date.now() - 7200000).toISOString(),
        isRead: this.readIds.has('std-notice-curfew'),
        targetTab: 'attendance',
      },
      {
        id: 'std-notice-mess',
        title: '🍽️ Weekly Dining Hall Special',
        message: 'South Indian coastal breakfast and dinner menu updated in Mess section.',
        category: 'SYSTEM',
        urgency: 'LOW',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        isRead: this.readIds.has('std-notice-mess'),
        targetTab: 'mess',
      },
    ];

    for (const ann of defaultAnnouncements) {
      if (!this.dismissedIds.has(ann.id)) {
        list.push(ann);
      }
    }

    // 4. Any custom notices created by Admin
    for (const cn of this.customNotifications) {
      if (!this.dismissedIds.has(`std-custom-${cn.id}`)) {
        list.push({
          id: `std-custom-${cn.id}`,
          title: cn.title,
          message: cn.message,
          category: cn.category,
          urgency: cn.urgency,
          createdAt: cn.createdAt,
          isRead: this.readIds.has(`std-custom-${cn.id}`),
          targetTab: 'notices',
        });
      }
    }

    // Sort by createdAt descending
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const unreadCount = list.filter((n) => !n.isRead).length;

    return {
      notifications: list,
      unreadCount,
    };
  }
}
