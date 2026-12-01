import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../users/user.types.js';
import {
  NotificationsService,
  type NotificationResponse,
} from './notifications.service.js';

/** Os avisos de quem está logado. */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Can.Anyone()
  @Get()
  list(@CurrentUser() user: AuthUser): Promise<NotificationResponse[]> {
    return this.notifications.list(user);
  }

  @Can.Anyone()
  @Get('unread-count')
  unreadCount(@CurrentUser() user: AuthUser): Promise<{ count: number }> {
    return this.notifications.unreadCount(user);
  }

  @Can.Anyone()
  @HttpCode(204)
  @Post('read')
  markAllRead(@CurrentUser() user: AuthUser): Promise<void> {
    return this.notifications.markAllRead(user);
  }
}
