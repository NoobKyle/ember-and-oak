import type { RequestHandler } from 'express';
import type { RecordType, SearchQuery } from '@ember/shared';
import { getRecordPreview } from '../services/records.service';
import { search } from '../services/search.service';
import * as users from '../services/user.service';
import { sendSuccess } from '../utils/response';

export const searchAll: RequestHandler = async (req, res) => {
  const { q } = req.query as SearchQuery;
  sendSuccess(res, await search(q));
};

export const recordPreview: RequestHandler = async (req, res) => {
  const { type, id } = req.params as { type: RecordType; id: string };
  sendSuccess(res, await getRecordPreview(type, id));
};

export const me: RequestHandler = async (_req, res) => {
  sendSuccess(res, await users.getCurrentUser());
};

export const notifications: RequestHandler = async (_req, res) => {
  sendSuccess(res, await users.listNotifications());
};

export const markRead: RequestHandler = async (req, res) => {
  await users.markNotificationRead(String(req.params.id));
  sendSuccess(res, await users.listNotifications());
};

export const markAllRead: RequestHandler = async (_req, res) => {
  await users.markAllNotificationsRead();
  sendSuccess(res, await users.listNotifications());
};
