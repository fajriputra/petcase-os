import { Controller, Get, Param, Query } from '@nestjs/common';
import { PublicEndpoint } from '../../common/auth/auth.decorators';
import { PlatformCmsService } from './platform-cms.service';

@Controller('public/cms')
export class PublicCmsController {
  constructor(private readonly platformCms: PlatformCmsService) {}

  @Get('articles')
  @PublicEndpoint()
  listPublishedArticles(
    @Query('category') category?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    return this.platformCms.listPublicArticles({ category, q, page, page_size: pageSize });
  }

  @Get('articles/:slug')
  @PublicEndpoint()
  getPublishedArticle(@Param('slug') slug: string) {
    return this.platformCms.getPublicArticleBySlug(slug);
  }

  @Get('site-config')
  @PublicEndpoint()
  getPublicSiteConfig() {
    return this.platformCms.getPublicSiteConfig();
  }
}
