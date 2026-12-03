export type NotificationCategory = 'ADMISSION' | 'MAINTENANCE' | 'PAYMENT' | 'OCCUPANCY' | 'SYSTEM';
export type NotificationUrgency = 'LOW' | 'NORMAL' | 'HIGH' | 'EMERGENCY';

export interface AdminNotification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  urgency: NotificationUrgency;
  createdAt: string;
  isRead: boolean;
  actionUrl: string;
  actionLabel: string;
  metadata?: Record<string, any>;
}

export interface NotificationResponse {
  notifications: AdminNotification[];
  unreadCount: number;
  summary: {
    admissions: number;
    maintenance: number;
    payments: number;
    occupancy: number;
    system: number;
  };
}

export interface CreateNotificationDto {
  title: string;
  message: string;
  category: NotificationCategory;
  urgency?: NotificationUrgency;
  actionUrl?: string;
  actionLabel?: string;
}

export type AssistantAlertType =
  | 'COMPLAINT'
  | 'UNPAID_FEE'
  | 'ADMISSION'
  | 'BOOKING'
  | 'MAINTENANCE_ROOM';

export type AssistantAlertSeverity = 'urgent' | 'warning' | 'info';

export interface AssistantAlert {
  id: string;
  type: AssistantAlertType;
  severity: AssistantAlertSeverity;
  title: string;
  botMessage: string;
  roomNumber?: string;
  residentName?: string;
  amountDue?: number;
  actionUrl: string;
  actionLabel: string;
  createdAt: string;
}

export interface AssistantBriefing {
  greeting: string;
  alerts: AssistantAlert[];
  summary: {
    totalAlerts: number;
    complaintsCount: number;
    unpaidCount: number;
    pendingAdmissionsCount: number;
    maintenanceRoomsCount: number;
    occupiedBeds: number;
    totalCapacity: number;
    totalRevenue: number;
  };
  generatedAt: string;
}

export interface AssistantQueryResponse {
  reply: string;
  alerts: AssistantAlert[];
  generatedAt: string;
}
