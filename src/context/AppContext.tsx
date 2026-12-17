import React from 'react';
import { AuthSessionProvider, useAuthSession } from '../shared/context/AuthSessionContext';
import { MarketplaceSharedProvider, useMarketplaceShared } from '../shared/context/MarketplaceSharedContext';
import { FarmerStoreProvider, useFarmerStore } from '../roles/farmer/FarmerStore';
import { LandownerStoreProvider, useLandownerStore } from '../roles/landowner/LandownerStore';
import { CompanyStoreProvider, useCompanyStore } from '../roles/company/CompanyStore';
import type { AppContextValue } from '../shared/context/AppContextTypes';

export type {
  AdminAuditLogItem,
  AppContextValue,
  AuthResolutionResult,
  CropHealthReportItem,
  DemoUserKey,
  ExpertTicketItem,
  FarmActivityItem,
  LandInterestProposal,
  LandWantedPost,
  NotificationItem,
  SaveErrorState,
  SystemTelemetryState,
  VisibilityLogItem,
} from '../shared/context/AppContextTypes';

export { useAuthSession } from '../shared/context/AuthSessionContext';
export { useMarketplaceShared } from '../shared/context/MarketplaceSharedContext';
export { useFarmerStore } from '../roles/farmer/FarmerStore';
export { useLandownerStore } from '../roles/landowner/LandownerStore';
export { useCompanyStore } from '../roles/company/CompanyStore';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <AuthSessionProvider>
      <MarketplaceSharedProvider>
        <FarmerStoreProvider>
          <LandownerStoreProvider>
            <CompanyStoreProvider>{children}</CompanyStoreProvider>
          </LandownerStoreProvider>
        </FarmerStoreProvider>
      </MarketplaceSharedProvider>
    </AuthSessionProvider>
  );
};

export function useApp(): AppContextValue {
  const auth = useAuthSession();
  const shared = useMarketplaceShared();
  const farmer = useFarmerStore();
  const landowner = useLandownerStore();
  const company = useCompanyStore();

  return {
    user: auth.user,
    firebaseUser: auth.firebaseUser,
    isOnline: auth.isOnline,
    lastDataUpdatedAt: auth.lastDataUpdatedAt,
    language: auth.language,
    dialect: auth.dialect,
    highContrast: auth.highContrast,
    lowDataMode: auth.lowDataMode,
    pinLocked: auth.pinLocked,
    sharedPhonePin: auth.sharedPhonePin,
    currentPath: auth.currentPath,
    parsedRoute: auth.parsedRoute,
    routeGuard: shared.routeGuard,
    activeMode: shared.activeMode,
    activeScreenLabel: shared.activeScreenLabel,
    farmerHasParcels: farmer.farmerHasParcels,
    farmerOperatedParcels: farmer.farmerOperatedParcels,
    landownerOwnedParcels: landowner.landownerOwnedParcels,
    companyVerification: shared.companyVerification,
    fromFarmReturnBanner: auth.fromFarmReturnBanner,
    dismissFromFarmBanner: auth.dismissFromFarmBanner,
    modeSheetOpen: auth.modeSheetOpen,
    setModeSheetOpen: auth.setModeSheetOpen,
    selectedParcelId: auth.selectedParcelId,
    askMitraOpen: auth.askMitraOpen,
    askMitraPrefill: auth.askMitraPrefill,
    pendingSyncCount: farmer.pendingSyncCount,
    saveError: auth.saveError,
    toastMessage: auth.toastMessage,
    parcels: shared.parcels,
    privateParcels: shared.privateParcels,
    soilAnalyses: farmer.soilAnalyses,
    crops: farmer.crops,
    schemes: farmer.schemes,
    mspTable: farmer.mspTable,
    terminology: farmer.terminology,
    knowledgeDocs: farmer.knowledgeDocs,
    mandiPrices: farmer.mandiPrices,
    procurementRates: company.procurementRates,
    companies: shared.companies,
    bids: shared.bids,
    deals: shared.deals,
    produceListings: shared.produceListings,
    orders: shared.orders,
    messages: shared.messages,
    trustSignals: shared.trustSignals,
    landAudits: landowner.landAudits,
    satelliteObs: farmer.satelliteObs,
    fpoGroups: farmer.fpoGroups,
    activities: farmer.activities,
    healthReports: farmer.healthReports,
    expertTickets: farmer.expertTickets,
    landSeekerProfile: farmer.landSeekerProfile,
    landProposals: shared.landProposals,
    landWantedPosts: farmer.landWantedPosts,
    notifications: auth.notifications,
    auditLogs: auth.auditLogs,
    visibilityLogs: landowner.visibilityLogs,
    guardianDecisions: shared.guardianDecisions,
    jobRuns: shared.jobRuns,
    dataSources: auth.dataSources,
    ownerInbox: shared.ownerInbox,
    systemTelemetry: shared.systemTelemetry,
    suspendedTargets: shared.suspendedTargets,
    mandiAlerts: farmer.mandiAlerts,
    buyerOffers: farmer.buyerOffers,
    procurementRequests: company.procurementRequests,
    companyTeamMembers: company.companyTeamMembers,
    navigate: auth.navigate,
    setLanguage: auth.setLanguage,
    setDialect: auth.setDialect,
    setHighContrast: auth.setHighContrast,
    setLowDataMode: auth.setLowDataMode,
    setSelectedParcelId: auth.setSelectedParcelId,
    openAskMitra: auth.openAskMitra,
    closeAskMitra: auth.closeAskMitra,
    clearSaveError: auth.clearSaveError,
    showToast: auth.showToast,
    enterDemoMode: shared.enterDemoMode,
    completeOnboardingUser: shared.completeOnboardingUser,
    signInWithGoogle: shared.signInWithGoogle,
    signInWithEmailPassword: shared.signInWithEmailPassword,
    signUpWithEmailPassword: shared.signUpWithEmailPassword,
    sendEmailSignInLink: shared.sendEmailSignInLink,
    completeEmailLinkSignIn: shared.completeEmailLinkSignIn,
    sendPasswordReset: shared.sendPasswordReset,
    signOutUser: shared.signOutUser,
    switchMode: shared.switchMode,
    addModeViaServer: shared.addModeViaServer,
    startHelpingFarmer: shared.startHelpingFarmer,
    exitHelpingFarmer: shared.exitHelpingFarmer,
    markChecklistStepDone: auth.markChecklistStepDone,
    setPinLock: auth.setPinLock,
    unlockPin: auth.unlockPin,
    lockScreenNow: auth.lockScreenNow,
    addParcel: farmer.addParcel,
    updateParcelVisibility: landowner.updateParcelVisibility,
    leaseOutParcelToOwnerMode: farmer.leaseOutParcelToOwnerMode,
    farmOwnedParcelMyself: landowner.farmOwnedParcelMyself,
    saveSoilAnalysis: farmer.saveSoilAnalysis,
    logFarmActivity: farmer.logFarmActivity,
    syncOfflineDrafts: farmer.syncOfflineDrafts,
    saveHealthReport: farmer.saveHealthReport,
    createExpertTicket: farmer.createExpertTicket,
    updateSeekerProfile: farmer.updateSeekerProfile,
    submitLandProposal: farmer.submitLandProposal,
    acceptLandProposal: landowner.acceptLandProposal,
    createLandWantedPost: farmer.createLandWantedPost,
    saveLandAudit: landowner.saveLandAudit,
    submitBid: company.submitBid,
    updateBidStatus: landowner.updateBidStatus,
    acceptBidToDeal: landowner.acceptBidToDeal,
    transitionDeal: landowner.transitionDeal,
    confirmOfflineSign: landowner.confirmOfflineSign,
    submitCompanyVerification: company.submitCompanyVerification,
    publishProcurementRate: company.publishProcurementRate,
    createProduceListing: farmer.createProduceListing,
    createProduceOrder: company.createProduceOrder,
    advanceProduceOrder: company.advanceProduceOrder,
    sendTranslatedMessage: landowner.sendTranslatedMessage,
    addMandiAlert: farmer.addMandiAlert,
    removeMandiAlert: farmer.removeMandiAlert,
    submitBuyerOffer: company.submitBuyerOffer,
    respondBuyerOffer: farmer.respondBuyerOffer,
    publishProcurementRequest: company.publishProcurementRequest,
    inviteTeamMember: company.inviteTeamMember,
    toggleDealMilestone: landowner.toggleDealMilestone,
    acceptCompanyRiskForDeal: landowner.acceptCompanyRiskForDeal,
    disputeDeal: landowner.disputeDeal,
    submitContentReport: shared.submitContentReport,
    emergencySuspendRestore: shared.emergencySuspendRestore,
    refreshGovernanceSummary: shared.refreshGovernanceSummary,
    refreshSatelliteNdvi: farmer.refreshSatelliteNdvi,
    registerFpoGroup: farmer.registerFpoGroup,
    pushNotification: auth.pushNotification,
    markAllNotificationsRead: auth.markAllNotificationsRead,
    exportUserDataJson: farmer.exportUserDataJson,
    requestAccountDeletion: auth.requestAccountDeletion,
  };
}
