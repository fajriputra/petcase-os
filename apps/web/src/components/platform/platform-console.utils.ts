import { ApiClientError } from '@/lib/api-client';
import type {
  CmsArticleFaqItem,
  CmsArticleFormState,
  CmsArticleSectionItem,
  PlatformCmsArticleItem,
  PlatformPlanDraft,
  PlatformPlanEntry,
} from './platform-console.types';

export function isMfaRequiredError(err: unknown): boolean {
  return err instanceof ApiClientError && err.subCode === 'MFA_REQUIRED';
}

export function sectionsToText(sections: CmsArticleSectionItem[]): string {
  return sections
    .map((sec) => {
      const lines = [`## ${sec.heading}`, ...sec.paragraphs];
      if (sec.checklist?.length) {
        lines.push(...sec.checklist.map((item) => `- ${item}`));
      }
      return lines.join('\n');
    })
    .join('\n\n');
}

export function textToSections(raw: string): CmsArticleSectionItem[] {
  const blocks = raw
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  const sections: CmsArticleSectionItem[] = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    let heading = 'Penjelasan';
    const paragraphs: string[] = [];
    const checklist: string[] = [];
    for (const line of lines) {
      if (line.startsWith('## ')) {
        heading = line.slice(3).trim();
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        checklist.push(line.slice(2).trim());
      } else {
        paragraphs.push(line);
      }
    }
    sections.push({
      heading,
      paragraphs,
      ...(checklist.length > 0 ? { checklist } : {}),
    });
  }
  return sections;
}

export function faqsToText(faqs: CmsArticleFaqItem[]): string {
  return faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join('\n\n');
}

export function textToFaqs(raw: string): CmsArticleFaqItem[] {
  const blocks = raw
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  const items: CmsArticleFaqItem[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim());
    const q = lines
      .find((l) => l.toLowerCase().startsWith('q:'))
      ?.slice(2)
      .trim();
    const a = lines
      .find((l) => l.toLowerCase().startsWith('a:'))
      ?.slice(2)
      .trim();
    if (q && a) items.push({ question: q, answer: a });
  }
  return items;
}

export function articleToFormState(article: PlatformCmsArticleItem): CmsArticleFormState {
  return {
    id: article.id,
    slug: article.slug,
    title: article.title,
    summary: article.summary,
    category: article.category,
    readingMinutes: String(article.reading_minutes),
    targetDiscoverHref: article.target_discover_href,
    targetDiscoverLabel: article.target_discover_label,
    recommendedBusinessType: article.recommended_business_type,
    keywordsCsv: article.keywords.join(', '),
    bodyMarkdown: sectionsToText(article.sections),
    faqText: faqsToText(article.faqs),
    authorName: article.author_name ?? '',
    authorRole: article.author_role ?? '',
    authorOrgSlug: article.author_org_slug ?? '',
    authorBranchCode: article.author_branch_code ?? '',
    isPublished: article.is_published,
  };
}

export function buildInitialPlansDraft(
  plans: PlatformPlanEntry[],
): Record<string, PlatformPlanDraft> {
  const init: Record<string, PlatformPlanDraft> = {};
  for (const p of plans) {
    init[p.code] = {
      name: p.name,
      description: p.description ?? '',
      price: String(Math.round(Number(p.price_amount))),
      maxBranches: String(p.max_branches ?? 1),
      maxStaff: String(p.max_staff ?? 5),
    };
  }
  return init;
}
