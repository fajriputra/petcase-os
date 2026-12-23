export interface GuideSection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly checklist?: readonly string[];
}

export interface GuideFaq {
  readonly question: string;
  readonly answer: string;
}

export interface PetCareGuide {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly category: 'Vaksinasi' | 'Darurat IGD' | 'Grooming' | 'Pet Hotel' | 'Nutrisi' | 'Klinis';
  readonly readingMinutes: number;
  readonly publishedAt: string;
  readonly updatedAt: string;
  readonly targetDiscoverHref: string;
  readonly targetDiscoverLabel: string;
  readonly recommendedBusinessType?: 'VETERINARY_CLINIC' | 'ANIMAL_HOSPITAL' | 'PETSHOP';
  readonly keywords: readonly string[];
  readonly sections: readonly GuideSection[];
  readonly faqs: readonly GuideFaq[];
}
