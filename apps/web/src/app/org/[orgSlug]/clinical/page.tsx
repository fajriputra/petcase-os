import { redirect } from 'next/navigation';

export default async function ClinicalIndexRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const resolvedSearch = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(resolvedSearch)) {
    if (Array.isArray(val)) {
      for (const item of val) qs.append(key, item);
    } else if (typeof val === 'string') {
      qs.set(key, val);
    }
  }
  const suffix = qs.toString();
  redirect(`/org/${orgSlug}/clinical/encounters${suffix ? `?${suffix}` : ''}`);
}
