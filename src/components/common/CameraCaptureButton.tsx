import React, { useEffect, useRef, useState } from 'react';
import { Camera, Upload, X, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface CapturedPhotoPayload {
  base64: string;
  mimeType: string;
  dataUrl: string;
}

interface CameraCaptureButtonProps {
  onCapture: (payload: CapturedPhotoPayload) => void;
  disabled?: boolean;
  cameraLabel?: string;
  uploadLabel?: string;
  className?: string;
}

async function compressImageSource(
  drawSource: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srcWidth: number,
  srcHeight: number,
): Promise<CapturedPhotoPayload> {
  const maxDim = 1024;
  let w = srcWidth || 800;
  let h = srcHeight || 600;
  if (w > maxDim || h > maxDim) {
    if (w >= h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D unavailable');
  }
  drawSource(ctx, w, h);

  let quality = 0.82;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 380000 && quality > 0.35) {
    quality -= 0.12;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  const base64 = dataUrl.split(',')[1] || '';
  return { base64, mimeType: 'image/jpeg', dataUrl };
}

export async function compressFileToPayload(file: File): Promise<CapturedPhotoPayload> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = async () => {
      try {
        const res = await compressImageSource(
          (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
          img.width,
          img.height,
        );
        URL.revokeObjectURL(url);
        resolve(res);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image decode failed'));
    };
    img.src = url;
  });
}

export const CameraCaptureButton: React.FC<CameraCaptureButtonProps> = ({
  onCapture,
  disabled = false,
  cameraLabel,
  uploadLabel,
  className = '',
}) => {
  const { t } = useTranslation();
  const [modalOpen, setModalOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!modalOpen) {
      stopStream();
      return;
    }
    let cancelled = false;
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t('common.camera_unavailable'));
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => undefined);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError(t('common.camera_permission_denied'));
        }
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [modalOpen, facingMode, t]);

  const handleOpenCamera = () => {
    if (disabled) return;
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      setModalOpen(true);
    } else {
      nativeCameraRef.current?.click();
    }
  };

  const handleSnapFrame = async () => {
    const video = videoRef.current;
    if (!video || capturing) return;
    setCapturing(true);
    try {
      const vw = video.videoWidth || 800;
      const vh = video.videoHeight || 600;
      const payload = await compressImageSource(
        (ctx, w, h) => ctx.drawImage(video, 0, 0, w, h),
        vw,
        vh,
      );
      stopStream();
      setModalOpen(false);
      onCapture(payload);
    } catch {
      setCameraError(t('common.camera_unavailable'));
    } finally {
      setCapturing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const payload = await compressFileToPayload(file);
      onCapture(payload);
    } catch {
      // ignore invalid image
    }
  };

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpenCamera}
        className="flex-1 min-h-[56px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors"
      >
        <Camera className="w-5 h-5 shrink-0" />
        <span>{cameraLabel || t('common.use_camera')}</span>
      </button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => fileInputRef.current?.click()}
        className="flex-1 min-h-[56px] px-4 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 disabled:opacity-50 text-stone-800 border border-stone-300 font-semibold flex items-center justify-center gap-2 transition-colors"
      >
        <Upload className="w-5 h-5 shrink-0" />
        <span>{uploadLabel || t('common.upload_photo')}</span>
      </button>

      <input
        ref={nativeCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-stone-900 text-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-stone-700">
            <div className="flex items-center justify-between px-4 py-3 border-b border-stone-800">
              <span className="font-semibold flex items-center gap-2">
                <Camera className="w-4 h-4 text-emerald-400" />
                {cameraLabel || t('common.use_camera')}
              </span>
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  setModalOpen(false);
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-stone-800 text-stone-300"
                aria-label={t('common.close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative bg-black aspect-[4/3] flex items-center justify-center">
              {cameraError ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-sm text-amber-300">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      stopStream();
                      setModalOpen(false);
                      nativeCameraRef.current?.click();
                    }}
                    className="min-h-[48px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                  >
                    {t('common.upload_photo')}
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {!cameraError && (
              <div className="p-4 flex items-center justify-between gap-3 bg-stone-900">
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                  }
                  className="min-h-[56px] px-4 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 flex items-center gap-2 text-sm font-medium"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{t('common.flip_camera')}</span>
                </button>
                <button
                  type="button"
                  disabled={capturing}
                  onClick={handleSnapFrame}
                  className="flex-1 min-h-[56px] px-6 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-base flex items-center justify-center gap-2"
                >
                  <Camera className="w-5 h-5" />
                  <span>{t('common.capture_photo')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
