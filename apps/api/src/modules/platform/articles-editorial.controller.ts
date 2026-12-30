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
} from '@nestjs/common';
import {
  CurrentAuth,
  PrincipalSurface,
  RequirePermission,
  RouteScope,
} from '../../common/auth/auth.decorators';
import type { AuthContext } from '../../common/auth/auth.types';
import { RequestMeta } from '../../common/http/request-meta.decorator';
import type { RequestMetaContext } from '../../common/http/request-meta.types';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import {
  CreateBusinessArticleDto,
  CreatePetParentArticleDto,
  ReportGuideArticleDto,
  UpdateBusinessArticleDto,
  UpdatePetParentArticleDto,
  UploadArticleMediaDto,
} from './articles-editorial.dto';
import { ArticlesEditorialService } from './articles-editorial.service';

@Controller('articles')
@RouteScope('ORG_READ_BRANCH_WRITE')
@RequirePermission('content.article.write')
export class OrgArticlesController {
  constructor(private readonly articles: ArticlesEditorialService) {}

  @Get('meta')
  getWorkspaceMeta(@CurrentAuth() auth: AuthContext) {
    return this.articles.getBusinessArticleWorkspaceMeta(auth);
  }

  @Get()
  listBusinessArticles(
    @CurrentAuth() auth: AuthContext,
    @Query('moderation_status') moderationStatus?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.articles.listBusinessArticles(auth, {
      moderation_status: moderationStatus,
      q,
      page,
      page_size: pageSize,
    });
  }

  @Post()
  createBusinessArticle(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreateBusinessArticleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articles.createBusinessArticle(auth, dto, meta.correlationId || undefined);
  }

  @Patch(':id')
  updateBusinessArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessArticleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articles.updateBusinessArticle(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete(':id')
  deleteBusinessArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articles.deleteBusinessArticle(auth, id, meta.correlationId || undefined);
  }
}

@Controller('portal/me/articles')
@PrincipalSurface('ANY')
@RouteScope('AUTH_ONLY')
export class PortalArticlesController {
  constructor(private readonly articles: ArticlesEditorialService) {}

  @Get('meta')
  getPetParentMeta() {
    return {
      allowed_categories: this.articles.getPetParentAllowedCategories(),
    };
  }

  @Get()
  listMyArticles(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.articles.listPetParentArticles(auth, { page, page_size: pageSize });
  }

  @Post()
  @PublicRateLimit({ keyPrefix: 'portal-article-create', limit: 20, windowSeconds: 3600 })
  createMyArticle(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: CreatePetParentArticleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articles.createPetParentArticle(auth, dto, meta.correlationId || undefined);
  }

  @Patch(':id')
  updateMyArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePetParentArticleDto,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articles.updatePetParentArticle(auth, id, dto, meta.correlationId || undefined);
  }

  @Delete(':id')
  deleteMyArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @RequestMeta() meta: RequestMetaContext,
  ) {
    return this.articles.deletePetParentArticle(auth, id, meta.correlationId || undefined);
  }
}

@Controller('guides')
@PrincipalSurface('ANY')
@RouteScope('AUTH_ONLY')
export class GuideInteractionsController {
  constructor(private readonly articles: ArticlesEditorialService) {}

  @Post('media/upload')
  @PublicRateLimit({ keyPrefix: 'guides-media-upload', limit: 60, windowSeconds: 600 })
  @HttpCode(HttpStatus.OK)
  uploadMedia(@CurrentAuth() auth: AuthContext, @Body() dto: UploadArticleMediaDto) {
    return this.articles.uploadArticleMedia(auth, dto);
  }

  @Get('me/bookmarks')
  listMyBookmarks(
    @CurrentAuth() auth: AuthContext,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.articles.listMyBookmarks(auth, { page, page_size: pageSize });
  }

  @Post(':slug/like')
  @HttpCode(HttpStatus.OK)
  toggleLike(@CurrentAuth() auth: AuthContext, @Param('slug') slug: string) {
    return this.articles.toggleLike(auth, slug);
  }

  @Post(':slug/bookmark')
  @HttpCode(HttpStatus.OK)
  toggleBookmark(@CurrentAuth() auth: AuthContext, @Param('slug') slug: string) {
    return this.articles.toggleBookmark(auth, slug);
  }

  @Post(':slug/report')
  reportArticle(
    @CurrentAuth() auth: AuthContext,
    @Param('slug') slug: string,
    @Body() dto: ReportGuideArticleDto,
  ) {
    return this.articles.reportArticle(auth, slug, dto);
  }
}
