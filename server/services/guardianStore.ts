import crypto from 'node:crypto';
import type {
  CompanyRecord,
  CropKnowledgeEntry,
  GovernmentSchemeEntry,
  GuardianDecisionLog,
  JobRunRecord,
  MspPriceEntry,
} from '../../src/domain/types';
import {
  DEMO_COMPANIES,
  DEMO_GUARDIAN_DECISIONS,
  DEMO_JOB_RUNS,
  SEED_CROPS,
  SEED_MSP_TABLE,
  SEED_SCHEMES,
} from '../../src/domain/seedData';
import { verifyCloudSchedulerOidc } from '../firebaseAdmin';
import { listCollectionDocs, persistCollectionDoc } from './sharedStore';

export interface SuspendedTargetRecord {
  targetType: 'user' | 'parcel' | 'produce_listing';
  targetId: string;
  suspended: boolean;
  reason: string;
  actorId: string;
  decisionId: string;
  updatedAt: string;
}

class GuardianStore {
  decisions: GuardianDecisionLog[] = [...DEMO_GUARDIAN_DECISIONS];
  jobRuns: JobRunRecord[] = [...DEMO_JOB_RUNS];
  companies: CompanyRecord[] = [...DEMO_COMPANIES];
  crops: CropKnowledgeEntry[] = [...SEED_CROPS];
  schemes: GovernmentSchemeEntry[] = [...SEED_SCHEMES];
  mspTable: MspPriceEntry[] = [...SEED_MSP_TABLE];
  strikesByActor = new Map<string, number>();
  reportsByTarget = new Map<string, Set<string>>();
  activeBidsByCompany = new Map<string, number>([['comp_sahyadri_millet', 1]]);
  ownerRiskAcceptedBids = new Set<string>();
  suspendedTargets = new Map<string, SuspendedTargetRecord>();

  async hydrateFromStore(): Promise<void> {
    const [remoteDecisions, remoteJobs, remoteCompanies, remoteSuspended] = await Promise.all([
      listCollectionDocs<GuardianDecisionLog>('guardianDecisions', 200),
      listCollectionDocs<JobRunRecord>('jobRuns', 50),
      listCollectionDocs<CompanyRecord>('companies', 100),
      listCollectionDocs<SuspendedTargetRecord>('suspendedTargets', 100),
    ]);
    if (remoteDecisions && remoteDecisions.length > 0) {
      remoteDecisions.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      const seen = new Set(remoteDecisions.map((d) => d.id));
      this.decisions = [
        ...remoteDecisions,
        ...DEMO_GUARDIAN_DECISIONS.filter((d) => !seen.has(d.id)),
      ].slice(0, 500);
    }
    if (remoteJobs && remoteJobs.length > 0) {
      remoteJobs.sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
      const seen = new Set(remoteJobs.map((j) => j.id));
      this.jobRuns = [...remoteJobs, ...DEMO_JOB_RUNS.filter((j) => !seen.has(j.id))].slice(0, 100);
    }
    if (remoteCompanies && remoteCompanies.length > 0) {
      const seen = new Set(remoteCompanies.map((c) => c.id));
      this.companies = [...remoteCompanies, ...DEMO_COMPANIES.filter((c) => !seen.has(c.id))];
    }
    if (remoteSuspended && remoteSuspended.length > 0) {
      for (const s of remoteSuspended) {
        if (s.targetType && s.targetId) {
          this.suspendedTargets.set(`${s.targetType}:${s.targetId}`, s);
        }
      }
    }
  }

  saveCompany(company: CompanyRecord): void {
    const idx = this.companies.findIndex((c) => c.id === company.id || c.ownerUserId === company.ownerUserId);
    if (idx >= 0) this.companies[idx] = company;
    else this.companies.unshift(company);
    void persistCollectionDoc('companies', company.id, company as unknown as Record<string, unknown>);
  }

  setSuspendedTarget(record: SuspendedTargetRecord): void {
    const key = `${record.targetType}:${record.targetId}`;
    this.suspendedTargets.set(key, record);
    void persistCollectionDoc('suspendedTargets', key, record as unknown as Record<string, unknown>);
  }

  recordStrike(actorId: string, strikeCount: number): void {
    this.strikesByActor.set(actorId, strikeCount);
    void persistCollectionDoc('guardianStrikes', actorId, { actorId, strikeCount, updatedAt: new Date().toISOString() });
  }

  recordRiskAccepted(bidId: string, ownerUid: string): void {
    this.ownerRiskAcceptedBids.add(bidId);
    void persistCollectionDoc('guardianRiskAcceptances', bidId, { bidId, ownerUid, acceptedAt: new Date().toISOString() });
  }

  appendDecision(
    entry: Omit<GuardianDecisionLog, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
  ): GuardianDecisionLog {
    const record: GuardianDecisionLog = {
      ...entry,
      id: entry.id || `gdec_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: entry.timestamp || new Date().toISOString(),
    };
    this.decisions.unshift(record);
    if (this.decisions.length > 500) {
      this.decisions.length = 500;
    }
    void persistCollectionDoc('guardianDecisions', record.id, record as unknown as Record<string, unknown>);
    return record;
  }

  appendJobRun(run: Omit<JobRunRecord, 'id'>): JobRunRecord {
    const record: JobRunRecord = {
      ...run,
      id: `job_${crypto.randomBytes(5).toString('hex')}`,
    };
    this.jobRuns.unshift(record);
    if (this.jobRuns.length > 100) {
      this.jobRuns.length = 100;
    }
    void persistCollectionDoc('jobRuns', record.id, record as unknown as Record<string, unknown>);
    return record;
  }

  getTierCounts() {
    const companyTiers = {
      registered: 0,
      system_checked: 0,
    };
    for (const c of this.companies) {
      if (c.trustTier === 'system_checked') companyTiers.system_checked += 1;
      else companyTiers.registered += 1;
    }
    const cropTiers = {
      ai_draft: 0,
      auto_checked: 0,
      needs_review: 0,
    };
    for (const cr of this.crops) {
      if (cr.trustTier === 'auto_checked') cropTiers.auto_checked += 1;
      else if (cr.trustTier === 'needs_review') cropTiers.needs_review += 1;
      else cropTiers.ai_draft += 1;
    }
    return { companyTiers, cropTiers };
  }
}

export const guardianStore = new GuardianStore();

export function isAuthorizedJobSecret(
  headers: Record<string, string | string[] | undefined>,
  configuredSecret = process.env.JOB_SECRET
): boolean {
  const secret = (configuredSecret || '').trim();
  if (!secret) return false;
  const headerVal =
    (typeof headers['x-job-secret'] === 'string' ? headers['x-job-secret'] : '') ||
    (typeof headers.authorization === 'string' && headers.authorization.startsWith('Bearer ')
      ? headers.authorization.slice(7).trim()
      : '');
  if (!headerVal || headerVal.length !== secret.length) return false;
  return crypto.timingSafeEqual(Buffer.from(headerVal), Buffer.from(secret));
}

export async function isAuthorizedScheduledJobRequest(
  headers: Record<string, string | string[] | undefined>
): Promise<{ authorized: boolean; method: 'oidc' | 'job_secret' | 'none' }> {
  if (isAuthorizedJobSecret(headers)) {
    return { authorized: true, method: 'job_secret' };
  }
  const oidcOk = await verifyCloudSchedulerOidc(headers);
  if (oidcOk) {
    return { authorized: true, method: 'oidc' };
  }
  return { authorized: false, method: 'none' };
}
