'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Crop, ImagePlus, RotateCcw, Trash2, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';
import { apiFetch } from '@/lib/api';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024; // 5MB limit

export interface AspectOption {
  label: string;
  ratio: number;
}

export const LOGO_ASPECT_OPTIONS: AspectOption[] = [
  { label: '1:1 Square', ratio: 1 },
  { label: '4:3 Badge', ratio: 4 / 3 },
  { label: '16:9 Wide', ratio: 16 / 9 },
];

export interface PhotoUploadCropperProps {
  label: string;
  value: string;
  altValue?: string;
  aspectRatio?: number; // e.g. 4 / 5 for people, 16 / 10 for gym story/gallery, 1 for logo
  aspectLabel?: string;
  aspectOptions?: AspectOption[];
  preserveTransparency?: boolean;
  uploadPurpose?: string;
  disabled?: boolean;
  fallbackPreview?: string;
  onChange: (nextUrl: string) => void;
  onAltChange?: (nextAlt: string) => void;
}

interface UploadSignaturePayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  uploadUrl: string;
}

export function PhotoUploadCropper({
  label,
  value,
  altValue = '',
  aspectRatio = 4 / 5,
  aspectLabel = '4:5',
  aspectOptions,
  preserveTransparency = false,
  uploadPurpose = 'website_asset',
  disabled = false,
  fallbackPreview,
  onChange,
  onAltChange,
}: PhotoUploadCropperProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  // Interactive crop state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [imgDim, setImgDim] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [activeAspect, setActiveAspect] = useState<AspectOption>(
    aspectOptions?.[0] ?? { label: aspectLabel, ratio: aspectRatio }
  );
  const dragPanRef = useRef<{ startX: number; startY: number; initX: number; initY: number } | null>(null);

  const minZoom = preserveTransparency ? 0.5 : 1;

  useEffect(() => {
    setActiveAspect(aspectOptions?.[0] ?? { label: aspectLabel, ratio: aspectRatio });
  }, [aspectLabel, aspectRatio, aspectOptions]);

  useEffect(() => {
    return () => {
      if (cropSrc && cropSrc.startsWith('blob:')) {
        URL.revokeObjectURL(cropSrc);
      }
    };
  }, [cropSrc]);

  const openFileForCrop = (file: File) => {
    setError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Invalid file format. Please upload a JPG, PNG, or WEBP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`Image exceeds 5MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`);
      return;
    }

    const objUrl = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      setImgDim({ w: probe.naturalWidth || 1000, h: probe.naturalHeight || 1250 });
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setActiveAspect(aspectOptions?.[0] ?? { label: aspectLabel, ratio: aspectRatio });
      setCropSrc(objUrl);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setError('Could not read the selected image.');
    };
    probe.src = objUrl;
  };

  const openExistingForCrop = () => {
    if (!value || disabled) return;
    setError(null);
    const probe = new Image();
    if (!value.startsWith('data:') && !value.startsWith('blob:')) {
      probe.crossOrigin = 'anonymous';
    }
    probe.onload = () => {
      setImgDim({ w: probe.naturalWidth || 1000, h: probe.naturalHeight || 1000 });
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setActiveAspect(aspectOptions?.[0] ?? { label: aspectLabel, ratio: aspectRatio });
      setCropSrc(value);
    };
    probe.onerror = () => {
      setError('Could not open existing image for cropping (CORS restriction). Upload from device to crop & zoom.');
    };
    probe.src = value;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (disabled) return;
    const f = e.dataTransfer.files?.[0];
    if (f) openFileForCrop(f);
  };

  const handleCropMouseDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragPanRef.current = { startX: e.clientX, startY: e.clientY, initX: pan.x, initY: pan.y };
  };

  const handleCropMouseMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const cur = dragPanRef.current;
    if (!cur) return;
    const dx = e.clientX - cur.startX;
    const dy = e.clientY - cur.startY;
    setPan({
      x: Math.max(-140, Math.min(140, cur.initX + dx)),
      y: Math.max(-140, Math.min(140, cur.initY + dy)),
    });
  };

  const handleCropMouseUp = () => {
    dragPanRef.current = null;
  };

  // Render cropped + resized WEBP (max 1200px wide) then upload via Cloudinary or store WebP fallback
  const handleConfirmCrop = async () => {
    if (!cropSrc || !imgDim) return;
    setError(null);
    setProgress(20);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        if (!cropSrc.startsWith('data:') && !cropSrc.startsWith('blob:')) {
          el.crossOrigin = 'anonymous';
        }
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load crop source'));
        el.src = cropSrc;
      });

      const currentRatio = activeAspect.ratio || aspectRatio;
      const targetW = Math.min(1200, Math.max(480, imgDim.w));
      const outW = Math.min(1200, targetW);
      const outH = Math.max(120, Math.round(outW / currentRatio));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Base cover (or contain for transparent logos) scale * zoom
      const baseScale = preserveTransparency
        ? Math.min(outW / img.naturalWidth, outH / img.naturalHeight)
        : Math.max(outW / img.naturalWidth, outH / img.naturalHeight);
      const coverScale = baseScale * zoom;
      const drawW = img.naturalWidth * coverScale;
      const drawH = img.naturalHeight * coverScale;
      const panFactor = outW / 260; // maps preview pan (~260px frame) cleanly to output canvas
      const drawX = (outW - drawW) / 2 + pan.x * panFactor;
      const drawY = (outH - drawH) / 2 + pan.y * panFactor;

      if (preserveTransparency) {
        ctx.clearRect(0, 0, outW, outH);
      } else {
        ctx.fillStyle = '#0b0b0d';
        ctx.fillRect(0, 0, outW, outH);
      }
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      setProgress(50);

      let webpBlob: Blob;
      try {
        webpBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('WebP encoding failed'))),
            'image/webp',
            preserveTransparency ? 0.92 : 0.86
          );
        });
      } catch {
        throw new Error('This remote image blocks browser cropping due to CORS. Upload from your device to crop & zoom.');
      }

      setProgress(72);

      // Prefer authenticated Cloudinary CDN upload so image is publicly accessible by URL
      let uploadedUrl: string | null = null;
      try {
        const sig = await apiFetch<UploadSignaturePayload>('/uploads/signature', {
          method: 'POST',
          body: JSON.stringify({ purpose: uploadPurpose }),
        });

        const form = new FormData();
        form.append('file', webpBlob, `${uploadPurpose}-${Date.now()}.webp`);
        form.append('api_key', sig.apiKey);
        form.append('timestamp', String(sig.timestamp));
        form.append('folder', sig.folder);
        form.append('signature', sig.signature);

        const cloudRes = await fetch(sig.uploadUrl, { method: 'POST', body: form });
        if (cloudRes.ok) {
          const cloudJson = await cloudRes.json();
          if (cloudJson?.secure_url) {
            uploadedUrl = String(cloudJson.secure_url);
          }
        }
      } catch {
        // Cloudinary optional in local/offline mode -> fall back cleanly to compressed WebP data URL
      }

      if (!uploadedUrl) {
        uploadedUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(webpBlob);
        });
      }

      setProgress(100);
      onChange(uploadedUrl);
      setCropSrc(null);
      window.setTimeout(() => setProgress(null), 500);
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : 'Photo upload failed');
    }
  };

  const previewSrc = value || fallbackPreview;

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[#CDB4DB]">
          {label} <span className="text-[10px] font-normal text-[#8996AD]">({aspectLabel} · max 5MB · WEBP)</span>
        </span>
        {value && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 text-[11px] text-rose-400 hover:underline disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" />
            <span>Remove</span>
          </button>
        )}
      </div>

      {/* Dropzone + Live Preview */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`flex flex-col sm:flex-row items-center gap-3 rounded-xl border border-dashed p-3 transition-colors ${
          dragOver
            ? 'border-[#D1F568] bg-[#D1F568]/10'
            : 'border-[#CDB4DB]/20 bg-[#0A1020]/70 hover:border-[#a64dff]/60'
        }`}
      >
        <div
          className="relative w-20 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#111114]"
          style={{ aspectRatio: String(aspectRatio) }}
        >
          {previewSrc ? (
            <img
              src={previewSrc}
              alt={altValue || label}
              className={`h-full w-full ${preserveTransparency ? 'object-contain p-1' : 'object-cover'}`}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-white/30">
              <ImagePlus className="h-5 w-5" />
            </div>
          )}
        </div>

        <div className="flex-1 space-y-2 text-center sm:text-left">
          <p className="text-[11px] text-[#8996AD]">
            Drag &amp; drop JPG, PNG, or WEBP here (auto-cropped to {aspectLabel} &amp; compressed to WebP)
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#a64dff] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{value ? 'Replace Photo' : 'Choose Photo'}</span>
            </button>
            {value && (
              <button
                type="button"
                disabled={disabled}
                onClick={openExistingForCrop}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D1F568]/40 bg-[#D1F568]/10 px-3 py-1.5 text-[11px] font-semibold text-[#D1F568] hover:bg-[#D1F568]/20 disabled:opacity-40"
              >
                <Crop className="h-3.5 w-3.5" />
                <span>Edit / Crop &amp; Zoom</span>
              </button>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CDB4DB]/20 bg-[#151F35] px-3 py-1.5 text-[11px] text-[#CDB4DB] hover:border-[#D1F568] disabled:opacity-40"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Camera</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) openFileForCrop(f);
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) openFileForCrop(f);
            }}
          />
        </div>
      </div>

      {/* Upload Progress Bar */}
      {progress !== null && (
        <div className="space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#a64dff] transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-[10px] text-[#D1F568]">Processing &amp; optimizing WebP... {progress}%</p>
        </div>
      )}

      {/* Validation / Upload Error */}
      {error && (
        <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
          {error}
        </p>
      )}

      {/* Alt Text Input (Accessibility & SEO) */}
      {onAltChange && (
        <input
          type="text"
          disabled={disabled}
          value={altValue}
          onChange={(e) => onAltChange(e.target.value)}
          placeholder="Photo alt text for accessibility & SEO (e.g. Founder Vikram training athletes)"
          className="w-full rounded-lg border border-[#CDB4DB]/[0.1] bg-[#0A1020] px-2.5 py-1.5 text-[11px] text-[#CDB4DB]"
        />
      )}

      {/* Interactive Crop & Zoom Modal */}
      {cropSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Crop photo"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#111114] p-5 space-y-4 text-white">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider">Crop &amp; Zoom ({activeAspect.label})</h3>
                <p className="text-[11px] text-white/60">Drag image to reposition, use slider or buttons to zoom</p>
              </div>
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                aria-label="Cancel crop"
                className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {aspectOptions && aspectOptions.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {aspectOptions.map((opt) => {
                  const selected = Math.abs(opt.ratio - activeAspect.ratio) < 0.01 && opt.label === activeAspect.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setActiveAspect(opt)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'bg-[#a64dff] text-white'
                          : 'border border-white/15 bg-white/5 text-white/70 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-center">
              <div
                onPointerDown={handleCropMouseDown}
                onPointerMove={handleCropMouseMove}
                onPointerUp={handleCropMouseUp}
                onPointerCancel={handleCropMouseUp}
                className="relative w-[260px] cursor-grab active:cursor-grabbing overflow-hidden rounded-xl border-2 border-[#a64dff] touch-none select-none"
                style={{
                  aspectRatio: String(activeAspect.ratio),
                  backgroundColor: preserveTransparency ? '#1a1b24' : '#0b0b0d',
                  backgroundImage: preserveTransparency
                    ? 'linear-gradient(45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.06) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.06) 75%)'
                    : undefined,
                  backgroundSize: preserveTransparency ? '16px 16px' : undefined,
                  backgroundPosition: preserveTransparency ? '0 0, 0 8px, 8px -8px, -8px 0px' : undefined,
                }}
              >
                <img
                  src={cropSrc}
                  alt="Crop preview"
                  draggable={false}
                  className={`pointer-events-none h-full w-full ${preserveTransparency ? 'object-contain' : 'object-cover'}`}
                  style={{
                    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                />
                {/* Rule of thirds guide */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 border border-white/20">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <span key={idx} className="border border-white/10" />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(minZoom, Number((z - 0.1).toFixed(2))))}
                aria-label="Zoom out"
                className="rounded-lg border border-white/15 p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <input
                type="range"
                min={minZoom}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Zoom level"
                className="w-full accent-[#a64dff]"
              />
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))))}
                aria-label="Zoom in"
                className="rounded-lg border border-white/15 p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-right text-[11px] tabular-nums text-white/75">{zoom.toFixed(1)}x</span>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                title="Reset zoom and position"
                aria-label="Reset zoom and position"
                className="rounded-lg border border-white/15 p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-white/75 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCrop}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#a64dff] px-4 py-1.5 text-xs font-bold text-white hover:opacity-90"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Crop &amp; Save WebP</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
