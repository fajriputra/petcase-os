'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, Lock, Pencil, Plus, Radio, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { IMAGING_MODALITY_OPTIONS } from './hospital-advanced.constants';
import type { ImagingStudyItem } from './hospital-advanced.types';

export function ImagingStudiesPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const pag = useServerPagination(10);

  // Create / Edit Study Drawer
  const [studyDrawerOpen, setStudyDrawerOpen] = useState(false);
  const [editingStudy, setEditingStudy] = useState<ImagingStudyItem | null>(null);
  const [imgPetId, setImgPetId] = useState('');
  const [modality, setModality] = useState('XRAY');
  const [bodyPart, setBodyPart] = useState('');
  const [studyUid, setStudyUid] = useState('');
  const [pacsUrl, setPacsUrl] = useState('');

  // Report Study Drawer
  const [reportStudy, setReportStudy] = useState<ImagingStudyItem | null>(null);
  const [findings, setFindings] = useState('');
  const [impression, setImpression] = useState('');

  // Delete ConfirmDialog
  const [deleteTarget, setDeleteTarget] = useState<ImagingStudyItem | null>(null);

  const petCombo = usePetCombobox(orgId, { enabled: studyDrawerOpen && !editingStudy });

  const imagingQuery = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'imaging', pag.page, pag.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<ImagingStudyItem[]>(
        `/hospital-advanced/imaging-studies?page=${pag.page}&page_size=${pag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const saveStudyMutation = useMutation({
    mutationFn: () => {
      if (!editingStudy && !imgPetId) {
        throw new Error('Pilih pasien hewan terlebih dahulu.');
      }
      if (!bodyPart.trim()) {
        throw new Error('Area tubuh pemeriksaan wajib diisi.');
      }
      if (editingStudy) {
        return apiRequest(`/hospital-advanced/imaging-studies/${editingStudy.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            modality,
            body_part: bodyPart.trim(),
            study_instance_uid: studyUid.trim() || undefined,
            pacs_viewer_url: pacsUrl.trim() || null,
          },
        });
      }
      return apiRequest('/hospital-advanced/imaging-studies', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          pet_id: imgPetId,
          modality,
          body_part: bodyPart.trim(),
          study_instance_uid: studyUid.trim() || undefined,
          pacs_viewer_url: pacsUrl.trim() || undefined,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editingStudy
          ? 'Studi radiologi berhasil diperbarui.'
          : 'Studi radiologi DICOM/PACS berhasil dicatat.',
      );
      setStudyDrawerOpen(false);
      setEditingStudy(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'imaging'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan studi radiologi.')),
  });

  const reportMutation = useMutation({
    mutationFn: () => {
      if (!reportStudy) throw new Error('Studi tidak dipilih.');
      if (!findings.trim() || !impression.trim()) {
        throw new Error('Temuan dan kesimpulan radiologi wajib diisi.');
      }
      return apiRequest(`/hospital-advanced/imaging-studies/${reportStudy.id}/report`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: {
          findings: findings.trim(),
          impression: impression.trim(),
        },
      });
    },
    onSuccess: () => {
      toast.success('Laporan radiologi berhasil diterbitkan dan dikunci.');
      setReportStudy(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'imaging'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menerbitkan laporan radiologi.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/hospital-advanced/imaging-studies/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Studi radiologi berhasil dihapus.');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'imaging'] });
    },
    onError: (e) => {
      toast.error(describeApiError(e, 'Gagal menghapus studi radiologi.'));
      setDeleteTarget(null);
    },
  });

  const openCreate = () => {
    setEditingStudy(null);
    setImgPetId('');
    setModality('XRAY');
    setBodyPart('');
    setStudyUid('');
    setPacsUrl('');
    setStudyDrawerOpen(true);
  };

  const openEdit = (st: ImagingStudyItem) => {
    setEditingStudy(st);
    setImgPetId(st.pet_id ?? '');
    setModality(st.modality);
    setBodyPart(st.body_part);
    setStudyUid(st.study_instance_uid);
    setPacsUrl(st.pacs_viewer_url ?? '');
    setStudyDrawerOpen(true);
  };

  const openReport = (st: ImagingStudyItem) => {
    setReportStudy(st);
    setFindings(st.findings ?? '');
    setImpression(st.impression ?? '');
  };

  const items = imagingQuery.data?.items ?? [];
  const meta = pag.resolveMeta(imagingQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Radiologi DICOM / PACS (${meta.totalItems})`}
        description="Catat studi X-Ray, USG, CT, MRI, tautan viewer PACS, dan terbitkan laporan radiolog."
        actions={
          canManage ? (
            <Button type="button" size="sm" onClick={openCreate} disabled={!branchId}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Studi Radiologi
            </Button>
          ) : undefined
        }
      >
        {imagingQuery.isError ? (
          <ErrorState error={imagingQuery.error} onRetry={() => void imagingQuery.refetch()} />
        ) : items.length === 0 && !imagingQuery.isLoading ? (
          <EmptyState
            compact
            icon={<Radio className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada studi radiologi"
            description="Tambahkan rekaman X-Ray, USG, CT, atau MRI pasien pada cabang ini."
            action={
              canManage ? (
                <Button type="button" size="sm" onClick={openCreate} disabled={!branchId}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tambah Studi Radiologi
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((st) => {
                const isReported = Boolean(st.reported_at);
                return (
                  <div
                    key={st.id}
                    className="rounded-xl border border-line bg-white p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-ink">
                            {formatEnumLabel(st.modality)} · {st.body_part}
                          </p>
                          <Badge tone="forest">{st.study_instance_uid.slice(-10)}</Badge>
                          <Badge tone={isReported ? 'ok' : 'warn'}>
                            {isReported ? 'Laporan Final' : 'Menunggu Laporan'}
                          </Badge>
                        </div>
                        <p className="mt-1 text-ink-mute">
                          Dilakukan: {formatDateTime(st.performed_at)}
                          {st.reported_at ? ` · Dilaporkan: ${formatDateTime(st.reported_at)}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {st.pacs_viewer_url && /^https?:\/\//i.test(st.pacs_viewer_url) && (
                          <a
                            href={st.pacs_viewer_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-paper-deep"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            PACS
                          </a>
                        )}
                        {canManage && !isReported ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => openReport(st)}
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              Tulis Laporan
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => openEdit(st)}
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Ubah
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                              onClick={() => setDeleteTarget(st)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Hapus
                            </Button>
                          </>
                        ) : isReported ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-paper-deep/70 px-2.5 py-1 text-xs font-medium text-ink-mute">
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            Terkunci
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {(st.findings || st.impression) && (
                      <div className="mt-2.5 space-y-1 rounded-lg border border-line/70 bg-paper/35 p-3">
                        {st.findings && (
                          <p className="text-ink-soft">
                            <strong className="text-ink">Temuan:</strong> {st.findings}
                          </p>
                        )}
                        {st.impression && (
                          <p className="text-ink-soft">
                            <strong className="text-ink">Kesan:</strong> {st.impression}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                pageSize={meta.pageSize}
                totalItems={meta.totalItems}
                totalPages={meta.totalPages}
                onPageChange={pag.setPage}
                onPageSizeChange={pag.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      {/* Drawer Tambah / Ubah Studi Radiologi */}
      <Drawer
        open={studyDrawerOpen}
        onClose={() => {
          if (!saveStudyMutation.isPending) {
            setStudyDrawerOpen(false);
            setEditingStudy(null);
          }
        }}
        title={editingStudy ? 'Ubah Studi Radiologi' : 'Tambah Studi Radiologi DICOM/PACS'}
        description="Catat modalitas pencitraan, area anatomi, dan tautan viewer PACS pasien."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={saveStudyMutation.isPending}
              onClick={() => {
                setStudyDrawerOpen(false);
                setEditingStudy(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="imaging-study-drawer-form"
              loading={saveStudyMutation.isPending}
              disabled={(!editingStudy && !imgPetId) || !bodyPart.trim()}
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              {editingStudy ? 'Simpan Perubahan' : 'Simpan Studi'}
            </Button>
          </>
        }
      >
        <form
          id="imaging-study-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveStudyMutation.mutate();
          }}
        >
          {!editingStudy && (
            <Field label="Pasien Hewan" htmlFor="img-pet" required>
              <Select
                id="img-pet"
                value={imgPetId}
                placeholder="Pilih pasien hewan…"
                {...petCombo.selectProps}
                onChange={(e) => setImgPetId(e.target.value)}
              />
            </Field>
          )}
          <Field label="Modalitas" htmlFor="img-mod" required>
            <Select
              id="img-mod"
              value={modality}
              options={IMAGING_MODALITY_OPTIONS}
              placeholder="Pilih modalitas…"
              onChange={(e) => setModality(e.target.value)}
            />
          </Field>
          <Field label="Area Tubuh / Proyeksi" htmlFor="img-body" required>
            <Input
              id="img-body"
              value={bodyPart}
              onChange={(e) => setBodyPart(e.target.value)}
              placeholder="Mis. Thorax Lateral & VD"
            />
          </Field>
          <Field label="Study Instance UID (opsional)" htmlFor="img-uid">
            <Input
              id="img-uid"
              value={studyUid}
              onChange={(e) => setStudyUid(e.target.value)}
              placeholder="Otomatis dibuat jika dikosongkan"
            />
          </Field>
          <Field label="URL PACS Viewer (opsional)" htmlFor="img-url">
            <Input
              id="img-url"
              value={pacsUrl}
              onChange={(e) => setPacsUrl(e.target.value)}
              placeholder="https://pacs.klinik.id/study/…"
            />
          </Field>
        </form>
      </Drawer>

      {/* Drawer Tulis Laporan Radiologi */}
      <Drawer
        open={Boolean(reportStudy)}
        onClose={() => {
          if (!reportMutation.isPending) setReportStudy(null);
        }}
        title="Tulis Laporan Radiologi"
        description={
          reportStudy
            ? `${formatEnumLabel(reportStudy.modality)} · ${reportStudy.body_part}`
            : undefined
        }
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={reportMutation.isPending}
              onClick={() => setReportStudy(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="imaging-report-drawer-form"
              loading={reportMutation.isPending}
              disabled={!findings.trim() || !impression.trim()}
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Terbitkan &amp; Kunci Laporan
            </Button>
          </>
        }
      >
        <form
          id="imaging-report-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            reportMutation.mutate();
          }}
        >
          <Alert tone="info">
            <p>
              Setelah diterbitkan, laporan radiologi bersifat final dan terkunci permanen sebagai
              bagian dari rekam medis pasien.
            </p>
          </Alert>
          <Field label="Temuan Radiologi (Findings)" htmlFor="rep-findings" required>
            <Textarea
              id="rep-findings"
              rows={5}
              value={findings}
              onChange={(e) => setFindings(e.target.value)}
              placeholder="Deskripsikan siluet jantung, lapang paru, struktur tulang, atau organ abdomen…"
            />
          </Field>
          <Field label="Kesan / Kesimpulan (Impression)" htmlFor="rep-impression" required>
            <Textarea
              id="rep-impression"
              rows={3}
              value={impression}
              onChange={(e) => setImpression(e.target.value)}
              placeholder="Kesimpulan utama diagnostik pencitraan…"
            />
          </Field>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus studi radiologi ini?"
        description={`Studi ${deleteTarget ? `${formatEnumLabel(deleteTarget.modality)} — ${deleteTarget.body_part}` : ''} yang belum dilaporkan akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </>
  );
}
