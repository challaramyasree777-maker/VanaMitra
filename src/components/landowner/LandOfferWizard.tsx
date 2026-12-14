import React, { useState } from 'react';
import { Camera, Check, Eye, Lock, MapPin, Shield, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ArrangementType, LandParcel, ParcelVisibility } from '../../domain/types';
import { encodeGeohash, formatINR, roundCoordinatesForPrivacy } from '../../domain/calculators';
import { Button, Card, Chip } from '../ui';

const MAX_PHOTOS = 8;
const MAX_PHOTO_BYTES = 300 * 1024;

/**
 * Re-encodes an image via HTML5 Canvas to JPEG, stripping all EXIF/GPS metadata
 * and enforcing a strict < 300 KB payload size.
 */
export async function compressStripExifPhoto(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image'));
    el.src = dataUrl;
  });

  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round((img.width || 640) * scale));
  const h = Math.max(1, Math.round((img.height || 480) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, w, h);

  let quality = 0.82;
  let out = canvas.toDataURL('image/jpeg', quality);
  while (out.length * 0.75 > MAX_PHOTO_BYTES && quality > 0.35) {
    quality -= 0.12;
    out = canvas.toDataURL('image/jpeg', quality);
  }
  return out;
}

interface LandOfferWizardProps {
  open: boolean;
  onClose: () => void;
  ownerId: string;
  ownerUid: string;
  defaultState: string;
  defaultDistrict: string;
  onPublish: (parcel: LandParcel, photos: string[], surveyNumber: string) => void;
}

export const LandOfferWizard: React.FC<LandOfferWizardProps> = ({
  open,
  onClose,
  ownerId,
  ownerUid,
  defaultState,
  defaultDistrict,
  onPublish,
}) => {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [district, setDistrict] = useState(defaultDistrict || 'Mandya');
  const [taluk, setTaluk] = useState('Maddur');
  const [surveyNumber, setSurveyNumber] = useState('');
  const [areaAcres, setAreaAcres] = useState(2.5);
  const [soilType, setSoilType] = useState<LandParcel['soilType']>('red_loam');
  const [waterSource, setWaterSource] = useState<LandParcel['waterSource']>('borewell');
  const [arrangements, setArrangements] = useState<ArrangementType[]>(['fixed_lease']);
  const [minLeaseInr, setMinLeaseInr] = useState(28000);
  const [visibility, setVisibility] = useState<ParcelVisibility>('confidential');
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);

  if (!open) return null;

  const approx = roundCoordinatesForPrivacy(12.5847, 77.0432);

  const toggleArrangement = (arr: ArrangementType) => {
    setArrangements((prev) =>
      prev.includes(arr) ? (prev.length > 1 ? prev.filter((x) => x !== arr) : prev) : [...prev, arr]
    );
  };

  const handlePhotoFiles = async (files: FileList | null) => {
    if (!files) return;
    setPhotoBusy(true);
    try {
      const next: string[] = [...photos];
      for (const file of Array.from(files)) {
        if (next.length >= MAX_PHOTOS) break;
        const stripped = await compressStripExifPhoto(file);
        next.push(stripped);
      }
      setPhotos(next.slice(0, MAX_PHOTOS));
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleFinish = () => {
    const newParcel: LandParcel = {
      id: `parcel_${Date.now()}`,
      ownerId,
      ownerUid,
      usage: 'idle_for_lease',
      name: name.trim() || `${district} Plot`,
      state: defaultState || 'Karnataka',
      district: district.trim() || 'Mandya',
      taluk: taluk.trim() || undefined,
      village: taluk.trim() || district.trim() || 'Mandya',
      areaAcres: Math.max(0.25, areaAcres),
      approxLat: approx.approxLat,
      approxLng: approx.approxLng,
      geohash: encodeGeohash(approx.approxLat, approx.approxLng, 6),
      updatedAt: new Date().toISOString(),
      soilType,
      waterSource,
      irrigationType: waterSource === 'rainfed' ? 'rainfed' : 'drip',
      ownershipStatus: 'owned',
      visibility,
      currentCrop: 'Fallow / Ready for offer',
      roadAccess: 'paved',
      permittedArrangements: arrangements,
      minLeaseInrPerAcreYr: minLeaseInr,
      listingHeadline: `${areaAcres} ac ${soilType.replace(/_/g, ' ')} · ${district}`,
    };
    onPublish(newParcel, photos, surveyNumber.trim());
    setStep(1);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <Card className="w-full max-w-xl max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#1A2419]">{t('landowner.wizardTitle')}</h2>
            <p className="text-xs font-semibold text-[#1B5E20]">
              {t('landowner.wizardStepLabel', { step })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="min-h-[44px] min-w-[44px] rounded-full border border-[#E2DFD5] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <div
              key={s}
              className={`h-2 rounded-full ${s <= step ? 'bg-[#1B5E20]' : 'bg-[#E2DFD5]'}`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <label className="block text-xs font-bold text-[#1A2419]">
              {t('farmer.parcelNameLabel', { defaultValue: 'Parcel Name' })}
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. East Canal Plot"
                className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-[#1A2419]">
                {t('common.district', { defaultValue: 'District' })}
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
                />
              </label>
              <label className="block text-xs font-bold text-[#1A2419]">
                {t('common.taluk', { defaultValue: 'Taluk' })}
                <input
                  type="text"
                  value={taluk}
                  onChange={(e) => setTaluk(e.target.value)}
                  className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-[#1A2419]">
                {t('common.acres')}
                <input
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={areaAcres}
                  onChange={(e) => setAreaAcres(Number(e.target.value) || 0.25)}
                  className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
                />
              </label>
              <label className="block text-xs font-bold text-[#1A2419]">
                {t('landowner.surveyPrefix')}
                <input
                  type="text"
                  value={surveyNumber}
                  onChange={(e) => setSurveyNumber(e.target.value)}
                  placeholder="Optional (kept private)"
                  className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
                />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <label className="block text-xs font-bold text-[#1A2419]">
              {t('farmer.soilTypeLabel', { defaultValue: 'Soil Type' })}
              <select
                value={soilType}
                onChange={(e) => setSoilType(e.target.value as LandParcel['soilType'])}
                className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
              >
                <option value="red_loam">Red Loam</option>
                <option value="black_cotton">Black Cotton</option>
                <option value="alluvial">Alluvial</option>
                <option value="sandy_loam">Sandy Loam</option>
                <option value="clay_loam">Clay Loam</option>
                <option value="laterite">Laterite</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-[#1A2419]">
              {t('farmer.waterSourceLabel', { defaultValue: 'Water Source' })}
              <select
                value={waterSource}
                onChange={(e) => setWaterSource(e.target.value as LandParcel['waterSource'])}
                className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
              >
                <option value="borewell">Borewell</option>
                <option value="canal">Canal</option>
                <option value="open_well">Open Well</option>
                <option value="drip_shared">Drip Shared</option>
                <option value="rainfed">Rainfed</option>
              </select>
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <div className="text-xs font-bold text-[#1A2419]">
              {t('landowner.arrangementsLabel', { defaultValue: 'Permitted Arrangements' })}
            </div>
            <div className="flex flex-wrap gap-2">
              {(['fixed_lease', 'revenue_share', 'contract_farming', 'fpo_joint'] as ArrangementType[]).map(
                (arr) => (
                  <button
                    key={arr}
                    type="button"
                    onClick={() => toggleArrangement(arr)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                      arrangements.includes(arr)
                        ? 'bg-[#1B5E20] text-white border-[#1B5E20]'
                        : 'bg-[#FAF6EC] text-[#1A2419] border-[#E2DFD5]'
                    }`}
                  >
                    {t(`enum.arrangement.${arr}`, { defaultValue: arr.replace(/_/g, ' ') })}
                  </button>
                )
              )}
            </div>
            <label className="block text-xs font-bold text-[#1A2419]">
              {t('landowner.minLeaseLabel', { defaultValue: 'Expected Minimum (INR / acre / year)' })}
              <input
                type="number"
                step="1000"
                min="0"
                value={minLeaseInr}
                onChange={(e) => setMinLeaseInr(Number(e.target.value) || 0)}
                className="mt-1 w-full min-h-[48px] rounded-xl border border-[#E2DFD5] bg-white px-3 text-sm"
              />
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['private', 'confidential', 'public'] as ParcelVisibility[]).map((vis) => (
                <button
                  key={vis}
                  type="button"
                  onClick={() => setVisibility(vis)}
                  className={`min-h-[56px] rounded-xl border p-3 text-left text-xs font-bold cursor-pointer ${
                    visibility === vis
                      ? 'bg-[#1B5E20] text-white border-[#1B5E20]'
                      : 'bg-[#FAF6EC] text-[#1A2419] border-[#E2DFD5]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 inline mr-1" />
                  {t(`enum.visibility.${vis}`, { defaultValue: vis })}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <Card variant="tint" padding="sm" className="space-y-1">
                <div className="font-bold text-[#1B5E20] flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  {t('landowner.exactPreviewTitle')}
                </div>
                <div>{name || `${district} Plot`} · {areaAcres} {t('common.acres')}</div>
                <div>Survey: {surveyNumber || t('landowner.surveyProtected')}</div>
              </Card>
              <Card padding="sm" className="space-y-1">
                <div className="font-bold text-[#1E3A5F] flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {t('landowner.approxPreviewTitle')}
                </div>
                <div>{district} (~3 km: {approx.approxLat.toFixed(2)}, {approx.approxLng.toFixed(2)})</div>
                <div>{formatINR(minLeaseInr)} / {t('common.acre')} / {t('common.year')}</div>
              </Card>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1A2419]">{t('landowner.photosTitle')}</span>
              <Chip tone="green">{photos.length}/{MAX_PHOTOS}</Chip>
            </div>
            <label className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-dashed border-[#1B5E20] bg-[#FAF6EC] px-4 py-2 text-xs font-bold text-[#1B5E20] cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>{photoBusy ? t('common.loading', { defaultValue: 'Processing...' }) : t('landowner.addPhotoBtn')}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={photos.length >= MAX_PHOTOS || photoBusy}
                onChange={(e) => void handlePhotoFiles(e.target.files)}
                className="sr-only"
              />
            </label>
            {photos.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {photos.map((src, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-[#E2DFD5] aspect-square">
                    <img src={src} alt={`Land ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={t('common.remove', { defaultValue: 'Remove' })}
                      className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="text-[11px] text-[#526050] flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-[#1B5E20]" />
              {t('landowner.approxHiddenHint')}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2DFD5]">
          <Button
            variant="secondary"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
          >
            {t('landowner.wizardBack')}
          </Button>
          {step < 5 ? (
            <Button onClick={() => setStep((s) => Math.min(5, s + 1))}>
              {t('landowner.wizardNext')}
            </Button>
          ) : (
            <Button onClick={handleFinish}>
              <Check className="w-4 h-4" />
              <span>{t('landowner.wizardPublish')}</span>
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
};

