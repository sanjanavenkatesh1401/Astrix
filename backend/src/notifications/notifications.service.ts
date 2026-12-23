import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async findAll(tenantId: string, userId: string) {
    const pool = this.databaseService.getPool();
    const result = await pool.query(
      `
      SELECT id, notification_type, message, status, created_at
      FROM public.notifications
      WHERE tenant_id = $1 AND (user_id = $2 OR user_id IS NULL)
      ORDER BY created_at DESC
      LIMIT 100
      `,
      [tenantId, userId],
    );

    const unread = result.rows.filter((n) => n.status !== 'read').length;
    return { notifications: result.rows, unread };
  }

  async markRead(tenantId: string, userId: string, id: string) {
    const result = await this.databaseService.getPool().query(
      `
      UPDATE public.notifications
      SET status = 'read'
      WHERE id = $1 AND tenant_id = $2 AND (user_id = $3 OR user_id IS NULL)
      RETURNING id, notification_type, message, status, created_at
      `,
      [id, tenantId, userId],
    );

    if (result.rowCount === 0) {
      throw new NotFoundException('Notification not found');
    }

    return { message: 'Notification marked as read', notification: result.rows[0] };
  }

  async markAllRead(tenantId: string, userId: string) {
    await this.databaseService.getPool().query(
      `
      UPDATE public.notifications
      SET status = 'read'
      WHERE tenant_id = $1 AND (user_id = $2 OR user_id IS NULL) AND status <> 'read'
      `,
      [tenantId, userId],
    );
    return { message: 'All notifications marked as read' };
  }
}
