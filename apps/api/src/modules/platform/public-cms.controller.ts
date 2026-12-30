import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { PublicEndpoint } from '../../common/auth/auth.decorators';
import { PublicRateLimit } from '../../common/rate-limit/public-rate-limit.decorator';
import { ArticlesEditorialService } from './articles-editorial.service';
import { PlatformCmsService } from './platform-cms.service';

@Controller('public/cms')
export class PublicCmsController {
  constructor(
    private readonly platformCms: PlatformCmsService,
    private readonly articlesEditorial: ArticlesEditorialService,
  ) {}

  @Get('articles')
  @PublicEndpoint()
  listPublishedArticles(
    @Query('category') category?: string,
    @Query('author_type') authorType?: string,
    @Query('species_tag') speciesTag?: string,
    @Query('org_slug') orgSlug?: string,
    @Query('sort') sort?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.articlesEditorial.listPublicArticles({
      category,
      author_type: authorType,
      species_tag: speciesTag,
      org_slug: orgSlug,
      sort,
      q,
      page,
      page_size: pageSize,
    });
  }

  @Get('articles/:slug')
  @PublicEndpoint()
  @PublicRateLimit({ keyPrefix: 'public-cms-article-slug', limit: 120, windowSeconds: 60 })
  async getPublishedArticle(
    @Param('slug') slug: string,
    @Req() req: { headers?: Record<string, string | string[] | undefined> },
  ) {
    const viewerUserId = await this.articlesEditorial.tryResolveOptionalUserId(req);
    return this.articlesEditorial.getPublicArticleBySlug(slug, viewerUserId);
  }

  @Get('site-config')
  @PublicEndpoint()
  getPublicSiteConfig() {
    return this.platformCms.getPublicSiteConfig();
  }
}
