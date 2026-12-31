'use client';

import { Camera, CameraOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { extractCheckinQrCode } from '@/lib/portal-pets.utils';

interface DetectedBarcodeLike {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: HTMLVideoElement): Promise<DetectedBarcodeLike[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

export function isCameraQrScanSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(getBarcodeDetectorCtor()) &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export interface ClinicQrCameraScannerProps {
  active: boolean;
  onDetected: (tokenCode: string) => void;
  onClose: () => void;
}

export function ClinicQrCameraScanner({
  active,
  onDetected,
  onClose,
}: ClinicQrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    async function startCamera() {
      const DetectorCtor = getBarcodeDetectorCtor();
      if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Peramban tidak mendukung pemindaian kamera QR bawaan.');
        return;
      }

      setCameraError(null);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const detector = new DetectorCtor({ formats: ['qr_code'] });
        const scanTick = async () => {
          if (cancelled) return;
          const currentVideo = videoRef.current;
          if (currentVideo && currentVideo.readyState >= 2) {
            try {
              const barcodes = await detector.detect(currentVideo);
              for (const item of barcodes) {
                const code = extractCheckinQrCode(item.rawValue);
                if (code) {
                  onDetectedRef.current(code);
                  return;
                }
              }
            } catch {
              // Abaikan galat frame tunggal
            }
          }
          if (!cancelled) {
            timerId = window.setTimeout(() => void scanTick(), 300);
          }
        };
        timerId = window.setTimeout(() => void scanTick(), 300);
      } catch {
        if (!cancelled) {
          setCameraError(
            'Izin kamera ditolak atau kamera tidak tersedia. Gunakan scanner USB atau ketik kode manual.',
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [active]);

  if (!active) return null;

  return (
    <div className="space-y-2 rounded-xl border border-forest-200 bg-forest-50/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-900">
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Arahkan kamera ke QR Check-In Pawrent</span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          iconLeft={<CameraOff className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onClose}
        >
          Tutup Kamera
        </Button>
      </div>

      {cameraError ? (
        <p className="rounded-lg border border-danger-200 bg-danger-50 px-3 py-2 text-xs text-danger-600">
          {cameraError}
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-ink">
          <video
            ref={videoRef}
            muted
            playsInline
            className="aspect-video w-full object-cover"
          />
        </div>
      )}
    </div>
  );
}
