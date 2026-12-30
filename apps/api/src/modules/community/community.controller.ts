import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CurrentAuth,
  PrincipalSurface,
  PublicEndpoint,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { DomainException } from '../../common/exceptions/domain.exception';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import {
  CreateCommunityCommentDto,
  CreateCommunityPostDto,
  FollowCommunityTargetDto,
  ReactCommunityPostDto,
  ReportCommunityContentDto,
  ResolveCommunityReportDto,
  UpdateCommunityCommentDto,
  UpdateCommunityPostDto,
  UpdateMyCommunityProfileDto,
  UploadCommunityImageDto,
  VoteCommunityPollDto,
} from './community.dto';
import { CommunityIdentityService } from './community.identity.service';
import { CommunityService } from './community.service';

const MAX_VIDEO_UPLOAD_BYTES = 20 * 1024 * 1024;

function readRawRequestBuffer(req: Request, maxBytes: number): Promise<Buffer> {
  const rawContentLength = req.headers['content-length'];
  const contentLengthStr = Array.isArray(rawContentLength) ? rawContentLength[0] : rawContentLength;
  if (contentLengthStr !== undefined) {
    const parsedLen = Number.parseInt(contentLengthStr, 10);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      return Promise.reject(
        new DomainException({
          status: HttpStatus.PAYLOAD_TOO_LARGE,
          code: 'VALIDATION_ERROR',
          message: 'Ukuran berkas video melebihi batas maksimum 20 MB.',
        }),
      );
    }
  }

  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) {
      return Promise.reject(
        new DomainException({
          status: HttpStatus.PAYLOAD_TOO_LARGE,
          code: 'VALIDATION_ERROR',
          message: 'Ukuran berkas video melebihi batas maksimum 20 MB.',
        }),
      );
    }
    return Promise.resolve(req.body);
  }

  const rawCt = req.headers['content-type'];
  const contentType = (Array.isArray(rawCt) ? rawCt[0] : (rawCt ?? '')).toLowerCase();
  const isParsedFormOrJson =
    contentType.includes('application/json') ||
    contentType.includes('application/x-www-form-urlencoded');

  if (
    isParsedFormOrJson ||
    req.readableEnded ||
    (req.body !== undefined &&
      req.body !== null &&
      typeof req.body === 'object' &&
      !req.readable)
  ) {
    return Promise.reject(
      new DomainException({
        status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        code: 'VALIDATION_ERROR',
        subCode: 'UNSUPPORTED_OR_UNSAFE_FILE',
        message:
          'Unggah video wajib mengirim biner mentah dengan Content-Type video/mp4 atau video/webm.',
      }),
    );
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        req.destroy();
        reject(
          new DomainException({
            status: HttpStatus.PAYLOAD_TOO_LARGE,
            code: 'VALIDATION_ERROR',
            message: 'Ukuran berkas video melebihi batas maksimum 20 MB.',
          }),
        );
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

@Controller('public/community')
export class PublicCommunityController {
  constructor(
    private readonly community: CommunityService,
    private readonly identity: CommunityIdentityService,
  ) {}

  @Get('stickers')
  @PublicEndpoint()
  listStickers() {
    return this.community.getStickersCatalog();
  }

  @Get('trending-tags')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'community-trending', limit: 60, windowSeconds: 60 })
  listTrendingTags() {
    return this.community.listTrendingHashtags();
  }

  @Get('posts')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'community-feed', limit: 90, windowSeconds: 60 })
  async listFeed(
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
    @Query('feed') feed?: string,
    @Query('category') category?: string,
    @Query('tag') tag?: string,
    @Query('city') city?: string,
    @Query('q') q?: string,
    @Query('author_handle') authorHandle?: string,
    @Query('pet_id') petId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const viewerUserId = await this.identity.tryResolveOptionalUserId(req);
    return this.community.listFeed(viewerUserId, {
      feed,
      category,
      tag,
      city,
      q,
      author_handle: authorHandle,
      pet_id: petId,
      page,
      page_size: pageSize,
    });
  }

  @Get('posts/:id')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'community-post-detail', limit: 120, windowSeconds: 60 })
  async getPostDetail(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
  ) {
    const viewerUserId = await this.identity.tryResolveOptionalUserId(req);
    return this.community.getPostById(id, viewerUserId);
  }

  @Get('posts/:id/comments')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'community-post-comments', limit: 120, windowSeconds: 60 })
  async listPostComments(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const viewerUserId = await this.identity.tryResolveOptionalUserId(req);
    return this.community.listComments(id, viewerUserId, { page, page_size: pageSize });
  }

  @Get('u/:handle')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'community-profile', limit: 90, windowSeconds: 60 })
  async getProfileByHandle(
    @Param('handle') handle: string,
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
  ) {
    const viewerUserId = await this.identity.tryResolveOptionalUserId(req);
    return this.community.getPublicProfileByHandle(handle, viewerUserId);
  }
}

@Controller('community')
@PrincipalSurface('ANY')
@RouteScope('AUTH_ONLY')
export class CommunityController {
  constructor(
    private readonly community: CommunityService,
    private readonly identity: CommunityIdentityService,
  ) {}

  @Get('me/identities')
  getMyIdentities(@CurrentAuth() auth: AuthContext) {
    return this.identity.listComposerIdentities(auth);
  }

  @Patch('me/profile')
  updateMyProfile(@CurrentAuth() auth: AuthContext, @Body() dto: UpdateMyCommunityProfileDto) {
    return this.community.updateMyCommunityProfile(auth, dto);
  }

  @Get('mentions/search')
  searchMentions(@Query('q') q?: string) {
    return this.community.searchMentions(q);
  }

  @Post('media/upload-image')
  @HttpCode(HttpStatus.OK)
  uploadImage(@CurrentAuth() auth: AuthContext, @Body() dto: UploadCommunityImageDto) {
    return this.community.uploadCommunityImage(auth, dto);
  }

  @Post('media/upload-video')
  @HttpCode(HttpStatus.OK)
  async uploadVideo(
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request,
    @Query('duration_seconds') durationRaw?: string,
  ) {
    let duration: number | undefined;
    if (durationRaw !== undefined && durationRaw.trim() !== '') {
      const parsed = Number(durationRaw);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 30) {
        throw new DomainException({
          status: HttpStatus.UNPROCESSABLE_ENTITY,
          code: 'VALIDATION_ERROR',
          message: 'Parameter duration_seconds harus bernilai lebih dari 0 hingga 30 detik.',
        });
      }
      duration = parsed;
    }
    const buffer = await readRawRequestBuffer(req, MAX_VIDEO_UPLOAD_BYTES);
    const mimeHeader = req.headers['content-type'];
    const declaredMime = typeof mimeHeader === 'string' ? mimeHeader.split(';')[0]?.trim() : undefined;
    return this.community.uploadCommunityVideo(auth, buffer, duration, declaredMime);
  }

  @Post('posts')
  createPost(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateCommunityPostDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.community.createPost(auth, dto, meta.correlationId || undefined);
  }

  @Patch('posts/:id')
  updatePost(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCommunityPostDto,
  ) {
    return this.community.updatePost(auth, id, dto);
  }

  @Delete('posts/:id')
  deletePost(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.deletePost(auth, id);
  }

  @Post('posts/:id/react')
  @HttpCode(HttpStatus.OK)
  toggleReaction(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReactCommunityPostDto,
  ) {
    return this.community.toggleReaction(auth, id, dto);
  }

  @Post('posts/:id/vote')
  @HttpCode(HttpStatus.OK)
  votePoll(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoteCommunityPollDto,
  ) {
    return this.community.votePoll(auth, id, dto);
  }

  @Post('posts/:id/bookmark')
  @HttpCode(HttpStatus.OK)
  toggleBookmark(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.toggleBookmark(auth, id);
  }

  @Post('posts/:id/comments')
  createComment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommunityCommentDto,
  ) {
    return this.community.createComment(auth, id, dto);
  }

  @Patch('comments/:id')
  updateComment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCommunityCommentDto,
  ) {
    return this.community.updateComment(auth, id, dto);
  }

  @Delete('comments/:id')
  deleteComment(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.deleteComment(auth, id);
  }

  @Post('comments/:id/like')
  @HttpCode(HttpStatus.OK)
  toggleCommentLike(@CurrentAuth() auth: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.community.toggleCommentLike(auth, id);
  }

  @Post('posts/:postId/comments/:commentId/pin')
  @HttpCode(HttpStatus.OK)
  togglePinComment(
    @CurrentAuth() auth: AuthContext,
    @Param('postId', ParseUUIDPipe) postId: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
  ) {
    return this.community.togglePinComment(auth, postId, commentId);
  }

  @Post('follow')
  @HttpCode(HttpStatus.OK)
  toggleFollow(@CurrentAuth() auth: AuthContext, @Body() dto: FollowCommunityTargetDto) {
    return this.community.toggleFollow(auth, dto);
  }

  @Post('block/:userId')
  @HttpCode(HttpStatus.OK)
  toggleBlockUser(
    @CurrentAuth() auth: AuthContext,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.community.toggleBlockUser(auth, userId);
  }

  @Get('notifications')
  listNotifications(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.community.listMyNotifications(auth, { page, page_size: pageSize });
  }

  @Post('notifications/read-all')
  @HttpCode(HttpStatus.OK)
  markNotificationsRead(@CurrentAuth() auth: AuthContext) {
    return this.community.markNotificationsRead(auth);
  }

  @Post('reports')
  reportContent(@CurrentAuth() auth: AuthContext, @Body() dto: ReportCommunityContentDto) {
    return this.community.reportContent(auth, dto);
  }
}

@Controller('platform/community')
@PrincipalSurface('PLATFORM_ADMIN')
@RouteScope('AUTH_ONLY')
export class PlatformCommunityModerationController {
  constructor(private readonly community: CommunityService) {}

  @Get('reports')
  listReports(
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.community.listModerationReports({ status, page, page_size: pageSize });
  }

  @Patch('reports/:id')
  resolveReport(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveCommunityReportDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.community.resolveModerationReport(
      auth,
      id,
      dto,
      meta.correlationId || undefined,
    );
  }
}
