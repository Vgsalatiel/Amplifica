import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Authenticate, CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { apiError } from '../../common/api-error.js';
import { ImageUpload } from '../images/image-upload.js';
import { RelationshipsService } from '../relationships/relationships.service.js';
import { MailService } from '../mail/mail.service.js';
import { ImagesService } from '../images/images.service.js';
import {
  toPrivateUser,
  toPublicUser,
  type AuthUser,
  type PrivateUserResponse,
  type PublicUserResponse,
} from './user.types.js';
import {
  searchUsersSchema,
  updateProfileSchema,
  type SearchUsersQuery,
  type UpdateProfileDto,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  private readonly toImageSet: ImagesService['toSet'];

  constructor(
    private readonly users: UsersService,
    private readonly mail: MailService,
    private readonly relationships: RelationshipsService,
    images: ImagesService,
  ) {
    this.toImageSet = (path) => images.toSet(path);
  }

  // As rotas "me" valem para qualquer pessoa logada (@Can.Anyone): quem faz a
  // requisição só alcança a própria conta, porque o id vem do token.

  /** Edita o perfil de quem está autenticado. */
  @Can.Anyone()
  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileDto,
  ): Promise<PrivateUserResponse> {
    return toPrivateUser(
      await this.users.updateProfile(user.id, body),
      this.toImageSet,
      this.mail.canDeliver,
    );
  }

  @Can.Anyone()
  @Put('me/avatar')
  @UseInterceptors(ImageUpload())
  async setAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<PrivateUserResponse> {
    return toPrivateUser(
      await this.users.setAvatar(user.id, file),
      this.toImageSet,
      this.mail.canDeliver,
    );
  }

  @Can.Anyone()
  @Delete('me/avatar')
  async removeAvatar(
    @CurrentUser() user: AuthUser,
  ): Promise<PrivateUserResponse> {
    return toPrivateUser(
      await this.users.removeAvatar(user.id),
      this.toImageSet,
      this.mail.canDeliver,
    );
  }

  /** Busca de perfis públicos. Fica antes de `:username`, que senão engoliria "search". */
  @Public()
  @Get('search')
  async search(
    @Query({ schema: searchUsersSchema }) query: SearchUsersQuery,
  ): Promise<PublicUserResponse[]> {
    const users = await this.users.search(query.q);
    return users.map((user) => toPublicUser(user, this.toImageSet));
  }

  /** Perfil público: qualquer visitante pode ver, menos quem foi bloqueada pela pessoa (login opcional). */
  @Authenticate({ optional: true })
  @Can.Anyone()
  @Get(':username')
  async getProfile(
    @CurrentUser() viewer: AuthUser | null,
    @Param('username') username: string,
  ): Promise<PublicUserResponse> {
    const user = await this.users.getByUsername(username);
    if (viewer && (await this.relationships.hasBlocked(user.id, viewer.id))) {
      throw new NotFoundException(
        apiError('user_not_found', 'Não existe um perfil com esse nome.'),
      );
    }
    return toPublicUser(user, this.toImageSet);
  }
}
