'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Send, ShieldCheck } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';
import type { WhatsappChannelItem } from './integrations.types';

const TEST_FORM_ID = 'whatsapp-test-send-form';

export function WhatsappTestDrawer({
  orgId,
  channel,
  onClose,
}: {
  orgId: string;
  channel: WhatsappChannelItem | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [recipientPhone, setRecipientPhone] = useState('');
  const [message, setMessage] = useState(
    'Halo! Ini pesan uji coba dari Pawsnora untuk memastikan koneksi WhatsApp Bisnis berjalan normal.',
  );
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    delivery_id: string;
    status: string;
    provider_message_id: string;
  } | null>(null);

  useEffect(() => {
    if (!channel) return;
    setErrMsg(null);
    setReceipt(null);
  }, [channel]);

  const testMut = useMutation({
    mutationFn: async () => {
      const res = await apiRequest<{
        delivery_id: string;
        status: string;
        provider_message_id: string;
      }>(`/integrations/whatsapp/${channel!.id}/test`, {
        method: 'POST',
        organizationId: orgId,
        body: {
          recipient_phone: recipientPhone.trim(),
          message: message.trim(),
        },
      });
      return res.data;
    },
    onSuccess: (data) => {
      setErrMsg(null);
      setReceipt(data);
      toast.success('Pesan uji WhatsApp berhasil dikirim.');
      void qc.invalidateQueries({ queryKey: ['whatsapp-deliveries', orgId] });
    },
    onError: (err) => {
      setReceipt(null);
      setErrMsg(describeApiError(err, 'Gagal mengirim pesan uji WhatsApp.'));
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!recipientPhone.trim() || !message.trim()) {
      setErrMsg('Nomor tujuan dan isi pesan wajib diisi.');
      return;
    }
    testMut.mutate();
  }

  return (
    <Drawer
      open={Boolean(channel)}
      onClose={() => {
        if (!testMut.isPending) onClose();
      }}
      size="md"
      title="Uji Kirim Pesan WhatsApp"
      description={
        channel
          ? `Pengirim: ${channel.phone_number_display} (${channel.sender_identifier})`
          : undefined
      }
      footer={
        <>
          <Button type="button" variant="secondary" disabled={testMut.isPending} onClick={onClose}>
            Tutup
          </Button>
          <Button
            type="submit"
            form={TEST_FORM_ID}
            loading={testMut.isPending}
            disabled={!channel || channel.connection_status !== 'CONNECTED' || !channel.is_active}
            iconLeft={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Kirim Pesan Uji
          </Button>
        </>
      }
    >
      {channel && (
        <form id={TEST_FORM_ID} noValidate onSubmit={handleSubmit} className="space-y-4">
          {channel.connection_status !== 'CONNECTED' && (
            <Alert tone="warn">
              Kanal ini berstatus <strong>{channel.connection_status}</strong>. Pindai QR atau ubah
              status koneksi menjadi Terhubung terlebih dahulu sebelum menguji pengiriman.
            </Alert>
          )}
          {errMsg && <Alert tone="danger">{errMsg}</Alert>}
          {receipt && (
            <Alert tone="ok">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="text-xs">
                  <p className="font-semibold">Pesan uji berhasil dikirim ({receipt.status})</p>
                  <p className="mt-1 font-mono text-[11px]">
                    ID Provider: {receipt.provider_message_id}
                  </p>
                </div>
              </div>
            </Alert>
          )}

          <Field
            label="Nomor WhatsApp Tujuan"
            hint="Gunakan nomor pribadi atau staf Anda (08xxx atau +628xxx)."
            required
          >
            <Input
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              placeholder="+62 812-3456-7890"
            />
          </Field>

          <Field label="Isi Pesan Uji" required>
            <Textarea
              rows={4}
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tuliskan pesan singkat untuk uji koneksi…"
            />
          </Field>

          <div className="flex items-start gap-2 rounded-xl border border-line bg-paper/55 p-3 text-xs text-ink-soft">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <span>
              Seluruh pesan uji dicatat pada tab <strong>Log Pengiriman WA</strong> dan wajib bebas
              dari rincian rekam medis sensitif (ADR-0013).
            </span>
          </div>
        </form>
      )}
    </Drawer>
  );
}
