'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Truck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import {
  EDI_INBOUND_STATUS_OPTIONS,
  EDI_INBOUND_TYPE_OPTIONS,
} from './intelligence.constants';
import type {
  EdiSupplierOption,
  EligibleEdiPoItem,
  SupplierEdiItem,
} from './intelligence.types';

export function EdiIngestDrawer({
  open,
  editing,
  orgId,
  branchId,
  onClose,
}: {
  open: boolean;
  editing: SupplierEdiItem | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const [messageType, setMessageType] = useState<'ASN_INBOUND' | 'INVOICE_INBOUND'>('ASN_INBOUND');
  const [supplierId, setSupplierId] = useState('');
  const [purchaseOrderId, setPurchaseOrderId] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [status, setStatus] = useState<'RECEIVED' | 'ACKNOWLEDGED' | 'DISCREPANCY' | 'PROCESSED'>(
    'RECEIVED',
  );
  const [etaDate, setEtaDate] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setMessageType(
        editing.message_type === 'INVOICE_INBOUND' ? 'INVOICE_INBOUND' : 'ASN_INBOUND',
      );
      setSupplierId(editing.supplier_id);
      setPurchaseOrderId(editing.purchase_order_id ?? '');
      setDocumentNumber(editing.document_number);
      const validStatuses = ['RECEIVED', 'ACKNOWLEDGED', 'DISCREPANCY', 'PROCESSED'] as const;
      setStatus(
        validStatuses.includes(editing.status as (typeof validStatuses)[number])
          ? (editing.status as (typeof validStatuses)[number])
          : 'RECEIVED',
      );
      const p = editing.payload ?? {};
      setEtaDate(typeof p.eta_date === 'string' ? p.eta_date : '');
      setNotes(typeof p.notes === 'string' ? p.notes : '');
    } else {
      setMessageType('ASN_INBOUND');
      setSupplierId('');
      setPurchaseOrderId('');
      setDocumentNumber('');
      setStatus('RECEIVED');
      setEtaDate('');
      setNotes('');
    }
  }, [open, editing]);

  const suppliersQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'edi-suppliers'],
    enabled: open && Boolean(branchId),
    queryFn: async () =>
      extractList<EdiSupplierOption>(
        (
          await apiRequest<EdiSupplierOption[]>('/intelligence/edi/suppliers', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const posQuery = useQuery({
    queryKey: ['intelligence', orgId, branchId, 'edi-eligible-pos'],
    enabled: open && Boolean(branchId),
    queryFn: async () =>
      extractList<EligibleEdiPoItem>(
        (
          await apiRequest<EligibleEdiPoItem[]>('/intelligence/edi/eligible-purchase-orders', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const supplierOptions = useMemo(
    () =>
      (suppliersQuery.data ?? []).map((s) => ({
        value: s.id,
        label: `${s.name} (${s.code})`,
      })),
    [suppliersQuery.data],
  );

  const filteredPoOptions = useMemo(() => {
    const allPos = posQuery.data ?? [];
    const matching = supplierId ? allPos.filter((po) => po.supplier_id === supplierId) : allPos;
    return [
      { value: '', label: 'Tanpa tautan PO' },
      ...matching.map((po) => ({
        value: po.id,
        label: `${po.po_number} · ${po.supplier_name}`,
      })),
    ];
  }, [posQuery.data, supplierId]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const basePayload: Record<string, unknown> = {
        ...(editing?.payload ?? {}),
        received_via: 'PETCARE-EDI-WEB',
        message_type: messageType,
        eta_date: etaDate.trim() || null,
        notes: notes.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (editing) {
        return apiRequest(`/intelligence/edi/messages/${editing.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            supplier_id: supplierId,
            purchase_order_id: purchaseOrderId || null,
            message_type: messageType,
            document_number: documentNumber.trim(),
            status,
            payload: basePayload,
          },
        });
      }

      return apiRequest('/intelligence/edi/ingest-asn', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          supplier_id: supplierId,
          purchase_order_id: purchaseOrderId || undefined,
          message_type: messageType,
          document_number: documentNumber.trim(),
          payload: basePayload,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editing
          ? 'Catatan dokumen EDI masuk berhasil diperbarui.'
          : 'Dokumen EDI masuk dari pemasok berhasil dicatat.',
      );
      onClose();
      void qc.invalidateQueries({ queryKey: ['intelligence', orgId, branchId, 'edi'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan dokumen EDI.')),
  });

  const docTrimmed = documentNumber.trim();
  const canSubmit = Boolean(supplierId) && docTrimmed.length >= 2 && !saveMutation.isPending;

  return (
    <Drawer
      open={open}
      onClose={() => !saveMutation.isPending && onClose()}
      size="md"
      title={editing ? 'Ubah Dokumen EDI Masuk' : 'Catat Dokumen EDI Masuk'}
      description="Rekam Advance Ship Notice (ASN) atau Faktur Pemasok masuk secara terstruktur untuk arsip cabang."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={saveMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="button"
            loading={saveMutation.isPending}
            disabled={!canSubmit}
            iconLeft={<Truck className="h-4 w-4" />}
            onClick={() => saveMutation.mutate()}
          >
            {editing ? 'Simpan Perubahan' : 'Simpan Dokumen EDI'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Jenis Dokumen Masuk" htmlFor="edi-msg-type" required>
          <Select
            id="edi-msg-type"
            value={messageType}
            options={EDI_INBOUND_TYPE_OPTIONS}
            onChange={(e) =>
              setMessageType(e.target.value as 'ASN_INBOUND' | 'INVOICE_INBOUND')
            }
          />
        </Field>

        <Field label="Pemasok" htmlFor="edi-sup" required>
          <Select
            id="edi-sup"
            value={supplierId}
            options={supplierOptions}
            placeholder="Pilih pemasok…"
            onChange={(e) => {
              setSupplierId(e.target.value);
              setPurchaseOrderId('');
            }}
          />
        </Field>

        <Field
          label="Tautkan Purchase Order (Opsional)"
          htmlFor="edi-po-link"
          hint="Menampilkan PO cabang aktif milik pemasok terpilih."
        >
          <Select
            id="edi-po-link"
            value={purchaseOrderId}
            options={filteredPoOptions}
            disabled={!supplierId}
            onChange={(e) => setPurchaseOrderId(e.target.value)}
          />
        </Field>

        <Field
          label="Nomor Dokumen Pemasok"
          htmlFor="edi-doc"
          required
          error={
            documentNumber.length > 0 && docTrimmed.length < 2
              ? 'Nomor dokumen minimal 2 karakter.'
              : undefined
          }
        >
          <Input
            id="edi-doc"
            maxLength={80}
            value={documentNumber}
            hasError={documentNumber.length > 0 && docTrimmed.length < 2}
            onChange={(e) => setDocumentNumber(e.target.value)}
            placeholder={
              messageType === 'ASN_INBOUND' ? 'Mis. ASN-2026-0041' : 'Mis. INV-SUP-2026-019'
            }
          />
        </Field>

        {editing && (
          <Field label="Status Dokumen" htmlFor="edi-status">
            <Select
              id="edi-status"
              value={status}
              options={EDI_INBOUND_STATUS_OPTIONS}
              onChange={(e) =>
                setStatus(
                  e.target.value as 'RECEIVED' | 'ACKNOWLEDGED' | 'DISCREPANCY' | 'PROCESSED',
                )
              }
            />
          </Field>
        )}

        <Field
          label={
            messageType === 'ASN_INBOUND'
              ? 'Estimasi Tanggal Tiba / ETA (Opsional)'
              : 'Tanggal Jatuh Tempo Faktur (Opsional)'
          }
          htmlFor="edi-eta"
        >
          <Input
            id="edi-eta"
            type="date"
            value={etaDate}
            onChange={(e) => setEtaDate(e.target.value)}
          />
        </Field>

        <Field label="Catatan Pengiriman / Referensi (Opsional)" htmlFor="edi-notes">
          <Textarea
            id="edi-notes"
            rows={3}
            maxLength={1000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Mis. Nomor resi ekspedisi, kondisi kemasan, atau referensi faktur pemasok…"
          />
        </Field>
      </div>
    </Drawer>
  );
}
