import { Module } from '@nestjs/common';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.js';
import { ModerationModule } from './modules/moderation/moderation.module.js';
import { ClipsModule } from './modules/clips/clips.module.js';
import { AttendanceModule } from './modules/attendance/attendance.module.js';
import { CommentsModule } from './modules/comments/comments.module.js';
import { GroupsModule } from './modules/groups/groups.module.js';
import { FavoritesModule } from './modules/favorites/favorites.module.js';
import { EngagementModule } from './modules/engagement/engagement.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { RelationshipsModule } from './modules/relationships/relationships.module.js';
import { SocialModule } from './modules/social/social.module.js';
import { TasteModule } from './modules/taste/taste.module.js';
import { ArtistsModule } from './modules/artists/artists.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { GenresModule } from './modules/genres/genres.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ImagesModule } from './modules/images/images.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { ReleasesModule } from './modules/releases/releases.module.js';
import { ReviewsModule } from './modules/reviews/reviews.module.js';
import { ShowsModule } from './modules/shows/shows.module.js';
import { TeamModule } from './modules/team/team.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    MailModule,
    ImagesModule,
    // A ordem importa: primeiro o guard que identifica o usuário (AuthModule),
    // depois o que decide se ele pode fazer o que pediu (AuthorizationModule).
    AuthModule,
    AuthorizationModule.forRoot({}),
    CatalogModule,
    UsersModule,
    GenresModule,
    ArtistsModule,
    ReleasesModule,
    ReviewsModule,
    ShowsModule,
    ClipsModule,
    AttendanceModule,
    CommentsModule,
    GroupsModule,
    FavoritesModule,
    SocialModule,
    NotificationsModule,
    RelationshipsModule,
    EngagementModule,
    TasteModule,
    ModerationModule,
    TeamModule,
    HealthModule,
  ],
})
export class AppModule {}
