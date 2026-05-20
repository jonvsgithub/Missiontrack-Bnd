import { Request, Response } from 'express';
import { Notification } from '../models';
import { sendSuccess, sendError } from '../utils/helpers';

// GET /api/v1/notifications
export const getNotifications = async (req: Request, res: Response): Promise<void> => {
  try {
    const { page = 1, limit = 30 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const { count, rows } = await Notification.findAndCountAll({
      where: { user_id: req.user!.id },
      order: [['createdAt', 'DESC']],
      limit: Number(limit), offset,
    });
    const unreadCount = await Notification.count({ where: { user_id: req.user!.id, is_read: false } });
    sendSuccess(res, { notifications: rows, unreadCount }, 'Notifications fetched', 200, {
      total: count, page: Number(page), limit: Number(limit), pages: Math.ceil(count / Number(limit)),
    });
  } catch { sendError(res, 'Failed to fetch notifications', 500); }
};

// PATCH /api/v1/notifications/:id/read
export const markAsRead = async (req: Request, res: Response): Promise<void> => {
  try {
    await Notification.update({ is_read: true }, { where: { id: req.params.id, user_id: req.user!.id } });
    sendSuccess(res, null, 'Marked as read');
  } catch { sendError(res, 'Failed to mark notification', 500); }
};

// PATCH /api/v1/notifications/read-all
export const markAllAsRead = async (req: Request, res: Response): Promise<void> => {
  try {
    await Notification.update({ is_read: true }, { where: { user_id: req.user!.id, is_read: false } });
    sendSuccess(res, null, 'All notifications marked as read');
  } catch { sendError(res, 'Failed to mark all notifications', 500); }
};
