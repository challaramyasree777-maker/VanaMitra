import React, { useMemo, useState } from 'react';
import { Briefcase, Compass, Flag, HelpCircle, Plus, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ArrangementType } from '../../domain/types';
import { computeLandFitScore } from '../../domain/marketplaceEngine';
import { useApp } from '../../context/AppContext';
import { useRegisterAction } from '../../voice/VoiceContext';
import { LeafletParcelMap } from '../common/LeafletParcelMap';
import { TransparencyAppealSheet } from '../common/TransparencyAppealSheet';
import { TrafficLightStatus } from '../common/AgronomyVisuals';
import { Button, Card, Chip, EmptyState, Field, INPUT_CLASS, Stat } from '../ui';

export const LandSeekerPanel: React.FC = () => {
  const { t } = useTranslation();
  const {
    user,
    parcels,
    landSeekerProfile,
    updateSeekerProfile,
    landProposals,
    submitLandProposal,
    landWantedPosts,
    createLandWantedPost,
    submitContentReport,
  } = useApp();

  const [selectedOppId, setSelectedOppId] = useState<string | null>(null);
  const [arrangement, setArrangement] = useState<ArrangementType>(
    landSeekerProfile.preferredArrangement
  );
  const [durationMonths, setDurationMonths] = useState(12);
  const [isGroup, setIsGroup] = useState(false);
  const [groupSize, setGroupSize] = useState(4);
  const [proposalNote, setProposalNote] = useState('');

  // S01 Discovery Filters
  const [filterDistrict, setFilterDistrict] = useState('');
  const [filterWater, setFilterWater] = useState('all');
  const [filterArrangement, setFilterArrangement] = useState('all');
  const [filterMinAcres, setFilterMinAcres] = useState('');

  // Why / Appeal Sheet
  const [whyTarget, setWhyTarget] = useState<{
    targetType: 'parcel' | 'land_interest';
    targetId: string;
    targetLabel?: string;
  } | null>(null);

  // Land wanted form
  const [wantedDistrict, setWantedDistrict] = useState(user?.district || 'Mandya');
  const [wantedAcres, setWantedAcres] = useState('3');
  const [wantedNote, setWantedNote] = useState('');

  // Only show owner-permitted parcels (confidential or public; never private) and exclude suspended/hidden
  const discoverableParcels = useMemo(
    () =>
      parcels.filter(
        (p) =>
          p.visibility !== 'private' &&
          p.moderationStatus !== 'suspended' &&
          p.moderationStatus !== 'auto_hidden'
      ),
    [parcels]
  );

  const filteredParcels = useMemo(() => {
    const qDist = filterDistrict.trim().toLowerCase();
    const minAc = Number(filterMinAcres) || 0;
    return discoverableParcels.filter((p) => {
      if (qDist && !`${p.district} ${p.taluk} ${p.state}`.toLowerCase().includes(qDist)) {
        return false;
      }
      if (filterWater !== 'all' && p.waterSource !== filterWater) return false;
      if (
        filterArrangement !== 'all' &&
        !(p.permittedArrangements || ['crop_share']).includes(filterArrangement as ArrangementType)
      ) {
        return false;
      }
      if (minAc > 0 && p.areaAcres < minAc) return false;
      return true;
    });
  }, [discoverableParcels, filterDistrict, filterWater, filterArrangement, filterMinAcres]);

  const scoredOpportunities = useMemo(
    () =>
      filteredParcels
        .map((p) => ({
          parcel: p,
          fit: computeLandFitScore(p, landSeekerProfile, user?.district, (k, params) => (params ? t(k, params) : t(k))),
        }))
        .sort((a, b) => b.fit.score - a.fit.score),
    [filteredParcels, landSeekerProfile, user?.district, t]
  );

  const hasActiveFilters =
    Boolean(filterDistrict.trim()) ||
    filterWater !== 'all' ||
    filterArrangement !== 'all' ||
    Boolean(filterMinAcres.trim());

  useRegisterAction('seeker.toggle_caretaker', {
    run: () => {
      const next = !landSeekerProfile.availableAsCaretaker;
      updateSeekerProfile({ availableAsCaretaker: next });
      return { ok: true, status: 'executed', message: t('seeker.caretakerToggle') };
    },
  });

  useRegisterAction('seeker.send_interest', {
    availability: () => ({ available: scoredOpportunities.length > 0 }),
    run: async (params) => {
      const query = typeof params.parcelName === 'string' ? params.parcelName.trim().toLowerCase() : '';
      const matched =
        (query
          ? scoredOpportunities.find((o) =>
              `${o.parcel.district} ${o.parcel.taluk} ${o.parcel.name}`.toLowerCase().includes(query)
            )
          : undefined) || scoredOpportunities[0];
      if (!matched) {
        return { ok: false, status: 'unavailable', message: t('seeker.noDiscoverableTitle') };
      }
      const p = matched.parcel;
      const arr =
        params.arrangementType === 'fixed_lease'
          ? 'cash_lease'
          : params.arrangementType === 'caretaker'
            ? 'farm_management'
            : params.arrangementType === 'contract'
              ? 'contract_farming'
              : params.arrangementType === 'crop_share'
                ? 'crop_share'
                : arrangement;
      const noteText =
        typeof params.note === 'string' && params.note.trim()
          ? params.note.trim()
          : proposalNote || t('seeker.notePlaceholder');
      await submitLandProposal({
        parcelId: p.id,
        parcelName: `${p.district} (${p.areaAcres} ${t('common.acShort')})`,
        arrangementType: arr,
        proposedDurationMonths: durationMonths,
        isGroupApplication: isGroup,
        groupSize: isGroup ? groupSize : undefined,
        note: noteText,
      });
      return {
        ok: true,
        status: 'executed',
        message: `${p.district} (${p.areaAcres} ${t('common.acShort')})`,
      };
    },
  });

  return (
    <div className="space-y-5 min-w-0">
      {/* Seeker Capability Profile & Caretaker Mode */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <Chip tone="green">{t('seeker.chip')}</Chip>
            <h1 className="text-2xl font-bold text-[#1A2419]">{t('seeker.headerTitle')}</h1>
            <p className="text-sm text-[#526050]">{t('seeker.privacySubtitle')}</p>
          </div>
          <label
            data-voice-target="seeker-caretaker-toggle"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-[#1B5E20]/40 bg-[#FAF6EC] px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            <input
              type="checkbox"
              checked={landSeekerProfile.availableAsCaretaker}
              onChange={(e) => updateSeekerProfile({ availableAsCaretaker: e.target.checked })}
              className="h-5 w-5 accent-[#1B5E20]"
            />
            <span>{t('seeker.caretakerToggle')}</span>
          </label>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
          <Stat
            label={t('seeker.expLabel')}
            value={t('seeker.expValue', { years: landSeekerProfile.experienceYears })}
          />
          <Stat
            label={t('seeker.teamLabel')}
            value={t('seeker.teamValue', { count: landSeekerProfile.labourTeamSize })}
          />
          <Stat
            label={t('seeker.prefCropsLabel')}
            value={landSeekerProfile.preferredCrops.join(', ')}
          />
          <Stat
            label={t('seeker.prefModeLabel')}
            value={t(`enum.arrangement.${landSeekerProfile.preferredArrangement}`, {
              defaultValue: landSeekerProfile.preferredArrangement.replace(/_/g, ' '),
            })}
          />
        </div>

        {/* S01 Discovery Filters */}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2.5 pt-2 border-t border-[#E2DFD5]">
          <input
            aria-label={t('seeker.filterDistrictPlaceholder')}
            placeholder={t('seeker.filterDistrictPlaceholder')}
            value={filterDistrict}
            onChange={(e) => setFilterDistrict(e.target.value)}
            className={INPUT_CLASS}
          />
          <select
            aria-label={t('seeker.filterWaterAria')}
            value={filterWater}
            onChange={(e) => setFilterWater(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="all">{t('seeker.allWaterSources')}</option>
            <option value="borewell">{t('enum.waterSource.borewell')}</option>
            <option value="canal">{t('enum.waterSource.canal')}</option>
            <option value="rainfed">{t('enum.waterSource.rainfed')}</option>
            <option value="open_well">{t('enum.waterSource.open_well')}</option>
          </select>
          <select
            aria-label={t('seeker.preferredArrangementLabel')}
            value={filterArrangement}
            onChange={(e) => setFilterArrangement(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="all">{t('seeker.allArrangements')}</option>
            <option value="crop_share">{t('enum.arrangement.crop_share')}</option>
            <option value="cash_lease">{t('enum.arrangement.cash_lease')}</option>
            <option value="farm_management">{t('enum.arrangement.farm_management')}</option>
            <option value="contract_farming">{t('enum.arrangement.contract_farming')}</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min="0"
              aria-label={t('seeker.minAcresLabel')}
              placeholder={t('seeker.filterMinAcresPlaceholder')}
              value={filterMinAcres}
              onChange={(e) => setFilterMinAcres(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
            {hasActiveFilters && (
              <Button
                size="compact"
                variant="secondary"
                onClick={() => {
                  setFilterDistrict('');
                  setFilterWater('all');
                  setFilterArrangement('all');
                  setFilterMinAcres('');
                }}
              >
                {t('seeker.clearFiltersBtn')}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Map + Scored Opportunities */}
      {discoverableParcels.length === 0 ? (
        <EmptyState
          icon={<Compass className="w-7 h-7" />}
          title={t('seeker.noDiscoverableTitle')}
          description={t('seeker.noDiscoverableDesc')}
        />
      ) : scoredOpportunities.length === 0 ? (
        <EmptyState
          icon={<Compass className="w-7 h-7" />}
          title={t('seeker.noLandMatches')}
          description={t('seeker.noDiscoverableDesc')}
          actionLabel={t('seeker.clearFiltersBtn')}
          onAction={() => {
            setFilterDistrict('');
            setFilterWater('all');
            setFilterArrangement('all');
            setFilterMinAcres('');
          }}
        />
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 min-w-0">
            <LeafletParcelMap
              centerLat={filteredParcels[0]?.approxLat || 14.2}
              centerLng={filteredParcels[0]?.approxLng || 76.2}
              zoom={7}
              markers={filteredParcels.map((p) => ({
                id: p.id,
                lat: p.approxLat,
                lng: p.approxLng,
                label: t('seeker.plotTitle', { district: p.district, acres: p.areaAcres }),
                subtitle: `${t(`enum.soilType.${p.soilType}`, { defaultValue: p.soilType })} · ${t(`enum.waterSource.${p.waterSource}`, { defaultValue: p.waterSource })}`,
              }))}
              heightClass="h-80"
            />
          </div>

          <div className="lg:col-span-7 space-y-3 min-w-0">
            {scoredOpportunities.map(({ parcel, fit }) => (
              <Card key={parcel.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <h2 className="text-lg font-bold text-[#1A2419]">
                      {t('seeker.plotTitle', { district: parcel.district, acres: parcel.areaAcres })}
                    </h2>
                    <div className="text-xs text-[#526050]">
                      {parcel.taluk}, {parcel.state} ·{' '}
                      {t(`enum.soilType.${parcel.soilType}`, { defaultValue: parcel.soilType })} ·{' '}
                      {t(`enum.waterSource.${parcel.waterSource}`, {
                        defaultValue: parcel.waterSource,
                      })}{' '}
                      ·{' '}
                      {t(`enum.visibility.${parcel.visibility}`, {
                        defaultValue: parcel.visibility,
                      })}{' '}
                      {parcel.isDemo ? `· ${t('common.demoData')}` : ''}
                    </div>
                  </div>
                  <TrafficLightStatus
                    light={fit.trafficLight}
                    label={t('seeker.fitMatch', { score: fit.score })}
                  />
                </div>

                <div className="text-xs text-[#1B5E20]">{fit.reasons.join(' · ')}</div>
                {fit.gaps.length > 0 && (
                  <div className="text-xs text-[#9A6700]">
                    {t('seeker.notePrefix')} {fit.gaps.join(' · ')}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs text-[#526050]">
                    {t('seeker.allowedPrefix')}{' '}
                    {(parcel.permittedArrangements || ['crop_share'])
                      .map((a) =>
                        t(`enum.arrangement.${a}`, { defaultValue: a.replace(/_/g, ' ') })
                      )
                      .join(', ')}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="compact"
                      data-voice-target="seeker-send-interest-btn"
                      onClick={() => setSelectedOppId(parcel.id)}
                    >
                      {t('seeker.sendInterestBtn')}
                    </Button>
                    <Button
                      size="compact"
                      variant="ghost"
                      onClick={() =>
                        submitContentReport(
                          'parcel',
                          parcel.id,
                          'Suspicious or advance-fee listing'
                        )
                      }
                    >
                      <Flag className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('seeker.reportListingBtn')}</span>
                    </Button>
                    <Button
                      size="compact"
                      variant="ghost"
                      aria-label={t('guardian.whyDecidedShort')}
                      onClick={() =>
                        setWhyTarget({
                          targetType: 'parcel',
                          targetId: parcel.id,
                          targetLabel: t('seeker.plotTitle', {
                            district: parcel.district,
                            acres: parcel.areaAcres,
                          }),
                        })
                      }
                    >
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    </Button>
                  </div>
                </div>

                {selectedOppId === parcel.id && (
                  <Card variant="tint" padding="sm" className="space-y-3">
                    <div className="font-bold text-sm text-[#1A2419]">
                      {t('seeker.interestCardHeading')}
                    </div>
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
                      <Field label={t('seeker.preferredArrangementLabel')} htmlFor={`arr-${parcel.id}`}>
                        <select
                          id={`arr-${parcel.id}`}
                          value={arrangement}
                          onChange={(e) => setArrangement(e.target.value as ArrangementType)}
                          className={INPUT_CLASS}
                        >
                          <option value="crop_share">{t('enum.arrangement.crop_share')}</option>
                          <option value="cash_lease">{t('enum.arrangement.cash_lease')}</option>
                          <option value="farm_management">
                            {t('enum.arrangement.farm_management')}
                          </option>
                          <option value="contract_farming">
                            {t('enum.arrangement.contract_farming')}
                          </option>
                        </select>
                      </Field>
                      <Field label={t('seeker.durationLabel')} htmlFor={`dur-${parcel.id}`}>
                        <input
                          id={`dur-${parcel.id}`}
                          type="number"
                          min="6"
                          max="120"
                          value={durationMonths}
                          onChange={(e) => setDurationMonths(Number(e.target.value) || 12)}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </Field>
                    </div>

                    <label className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isGroup}
                        onChange={(e) => setIsGroup(e.target.checked)}
                        className="h-5 w-5 accent-[#1B5E20]"
                      />
                      <Users className="w-4 h-4 shrink-0" />
                      <span>{t('seeker.groupApplicationLabel', { size: groupSize })}</span>
                    </label>

                    {isGroup && (
                      <Field label={t('seeker.groupSizeLabel')} htmlFor={`grp-${parcel.id}`}>
                        <input
                          id={`grp-${parcel.id}`}
                          type="number"
                          min="2"
                          max="25"
                          value={groupSize}
                          onChange={(e) => setGroupSize(Number(e.target.value) || 2)}
                          className={`${INPUT_CLASS} w-40 tabular-nums`}
                        />
                      </Field>
                    )}

                    <Field label={t('seeker.croppingPlanLabel')} htmlFor={`note-${parcel.id}`}>
                      <textarea
                        id={`note-${parcel.id}`}
                        rows={2}
                        value={proposalNote}
                        onChange={(e) => setProposalNote(e.target.value)}
                        placeholder={t('seeker.notePlaceholder')}
                        className={INPUT_CLASS}
                      />
                    </Field>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="compact"
                        onClick={async () => {
                          await submitLandProposal({
                            parcelId: parcel.id,
                            parcelName: `${parcel.district} (${parcel.areaAcres} ${t('common.acShort')})`,
                            arrangementType: arrangement,
                            proposedDurationMonths: durationMonths,
                            isGroupApplication: isGroup,
                            groupSize: isGroup ? groupSize : undefined,
                            note: proposalNote || t('seeker.notePlaceholder'),
                          });
                          setProposalNote('');
                          setSelectedOppId(null);
                        }}
                      >
                        {t('seeker.submitInterestBtn')}
                      </Button>
                      <Button
                        size="compact"
                        variant="secondary"
                        onClick={() => setSelectedOppId(null)}
                      >
                        {t('common.cancel')}
                      </Button>
                    </div>
                  </Card>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Sent Proposals & Land Wanted Posts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="space-y-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <Briefcase className="w-4 h-4 text-[#1B5E20] shrink-0" />
            <span>{t('seeker.sentCardsTitle', { count: landProposals.length })}</span>
          </div>
          {landProposals.length === 0 ? (
            <p className="text-sm text-[#526050]">{t('seeker.noInterests')}</p>
          ) : (
            landProposals.map((pr) => (
              <Card key={pr.id} variant="tint" padding="sm" className="space-y-1.5">
                <div className="flex flex-wrap justify-between items-center gap-2 font-semibold text-sm">
                  <span>{pr.parcelName}</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Chip tone={pr.status === 'accepted_in_principle' ? 'green' : 'amber'}>
                      {t(`enum.dealState.${pr.status}`, {
                        defaultValue: pr.status.replace(/_/g, ' '),
                      })}
                    </Chip>
                    {pr.moderationStatus && pr.moderationStatus !== 'visible' && (
                      <Chip tone="red">{pr.moderationStatus}</Chip>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setWhyTarget({
                          targetType: 'land_interest',
                          targetId: pr.id,
                          targetLabel: pr.parcelName,
                        })
                      }
                      className="text-xs underline text-[#526050] cursor-pointer"
                    >
                      {t('guardian.whyDecidedShort')}
                    </button>
                  </div>
                </div>
                <div className="text-xs text-[#526050]">
                  {t(`enum.arrangement.${pr.arrangementType}`, {
                    defaultValue: pr.arrangementType.replace(/_/g, ' '),
                  })}{' '}
                  · {pr.proposedDurationMonths} {t('common.months')}
                  {pr.isGroupApplication
                    ? ` · ${t('landowner.groupBadge', { size: pr.groupSize })}`
                    : ''}
                </div>
                <div className="text-xs text-[#1A2419]">{pr.note}</div>
              </Card>
            ))
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <Compass className="w-4 h-4 text-[#1B5E20] shrink-0" />
            <span>{t('seeker.wantedTitle')}</span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
            <Field label={t('seeker.desiredDistrictLabel')} htmlFor="wanted-district">
              <input
                id="wanted-district"
                value={wantedDistrict}
                onChange={(e) => setWantedDistrict(e.target.value)}
                placeholder={t('seeker.desiredDistrictLabel')}
                className={INPUT_CLASS}
              />
            </Field>
            <Field label={t('seeker.minAcresLabel')} htmlFor="wanted-acres">
              <input
                id="wanted-acres"
                type="number"
                value={wantedAcres}
                onChange={(e) => setWantedAcres(e.target.value)}
                placeholder={t('seeker.minAcresLabel')}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </Field>
          </div>
          <Field label={t('seeker.wantedNoteLabel')} htmlFor="wanted-note">
            <textarea
              id="wanted-note"
              rows={2}
              value={wantedNote}
              onChange={(e) => setWantedNote(e.target.value)}
              placeholder={t('seeker.wantedPlaceholder')}
              className={INPUT_CLASS}
            />
          </Field>
          <Button
            size="compact"
            onClick={async () => {
              await createLandWantedPost({
                district: wantedDistrict,
                state: user?.state || 'Karnataka',
                preferredCrops: landSeekerProfile.preferredCrops,
                minAcres: Number(wantedAcres) || 2,
                maxAcres: (Number(wantedAcres) || 2) + 3,
                arrangementType: landSeekerProfile.preferredArrangement,
                caretakerAvailable: landSeekerProfile.availableAsCaretaker,
                note: wantedNote || t('seeker.wantedPlaceholder'),
              });
              setWantedNote('');
            }}
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{t('seeker.postWantedBtn')}</span>
          </Button>

          <div className="space-y-2 pt-2">
            {landWantedPosts.map((post) => (
              <Card key={post.id} variant="tint" padding="sm" className="text-xs space-y-1">
                <div className="font-bold text-sm text-[#1A2419]">
                  {t('seeker.seekingSummary', {
                    min: post.minAcres,
                    max: post.maxAcres,
                    district: post.district,
                    state: post.state,
                  })}
                </div>
                <div className="text-[#526050]">
                  {post.preferredCrops.join(', ')} ·{' '}
                  {post.caretakerAvailable
                    ? t('seeker.caretakerReady')
                    : t('seeker.cultivationMode')}
                </div>
              </Card>
            ))}
          </div>
        </Card>
      </section>

      {whyTarget && (
        <TransparencyAppealSheet
          open={Boolean(whyTarget)}
          onClose={() => setWhyTarget(null)}
          targetType={whyTarget.targetType}
          targetId={whyTarget.targetId}
          targetLabel={whyTarget.targetLabel}
        />
      )}
    </div>
  );
};

