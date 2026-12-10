# VanaMitra Voice Copilot — Action Catalogue & Safety Policy

Every button, navigation item, and interactive tool that the VanaMitra Voice Copilot can trigger is explicitly declared in `src/voice/actions.ts`. The copilot never scrapes the DOM or clicks unlabelled elements — it calls registered actions via `search_actions` and `perform_action`, and operates fields via `fill_field`.

## Risk Tiers
- **`safe`**: Executes or navigates immediately (`mode: "do"`) or highlights the button with the Spotlight ring (`mode: "show"`).
- **`confirm`**: Client enforces `evaluateConfirmGate`. Model can NEVER self-confirm. Displays an explicit **Yes / No** confirmation dialog (with message/document/offer readback) until the user taps Yes or speaks an unmistakable confirmation word (`YES_WORDS_BY_LANG`).
- **`voice_blocked`**: Strictly blocked from voice execution (`me.enter_otp`, `owner.confirm_agreement`, `company.confirm_payment`, `market.confirm_seller_payment`). Displays a clear tap-directly security notice and highlights the real UI control.

## Voice-Fillable Field Rules
- **Blocked (`sensitive` / pattern match `otp|pin|password|passcode|secret|token|cvv`)**: Rejected immediately (`VOICE_OTP_BLOCKED`).
- **Document / Number Readback (`document_number` / `gstin|cin|llpin|pan|udyam|aadhaar|survey|account|ifsc|mobile|phone`)**: Always triggers read-back Yes/No confirmation before populating the input.

## Action Catalogue (48 Actions)

| Action ID | Default Label | Modes | Route | Risk | Requires | Selector (`data-voice-target`) |
| --- | --- | --- | --- | --- | --- | --- |
| `app.help_options` | Show what I can do here | All | Current | `safe` | — | `[data-voice-target="voice-mic-fab"]` |
| `app.explain_screen` | Read & explain this screen | All | Current | `safe` | — | `main` |
| `app.go_back` | Go back | All | History | `safe` | — | `[data-voice-target="app-back-button"]` |
| `app.set_language` | Change app language | All | Current | `safe` | — | `[data-voice-target="header-lang-select"]` |
| `app.switch_mode` | Switch mode | Farmer, Landowner, Company, Admin | Target default | `safe` | — | `[data-voice-target="header-mode-switch"]` |
| `app.add_mode` | Add another mode | Farmer, Landowner, Company | Target default | `confirm` | — | `[data-voice-target="header-mode-switch"]` |
| `app.open_ask_mitra` | Open Ask Mitra agronomy Q&A | Farmer, Landowner, Company | `/farmer/home` | `safe` | — | `[data-voice-target="header-ask-mitra"]` |
| `app.call_helpline` | Call Kisan Helpline / escalate | Farmer, Landowner, Company, Admin | Current | `safe` | — | `[data-voice-target="voice-helpline-btn"]` |
| `app.toggle_high_contrast` | Toggle high contrast sunlight mode | Farmer, Landowner, Company, Onboarding | Current | `safe` | — | `[data-voice-target="header-contrast-chip"]` |
| `app.toggle_low_data` | Toggle low data mode | Farmer, Landowner, Company | Current | `safe` | — | `[data-voice-target="header-lowdata-chip"]` |
| `onboarding.try_demo` | Try Demo Mode | Onboarding | `/farmer/home` | `safe` | — | `[data-voice-target="onboarding-try-demo"]` |
| `onboarding.continue` | Continue onboarding | Onboarding | Current | `safe` | — | `[data-voice-target="onboarding-continue"]` |
| `onboarding.skip_intro` | Skip intro slides | Onboarding | Current | `safe` | — | `[data-voice-target="onboarding-skip-intro"]` |
| `nav.farmer.home` | Open Farmer Home | Farmer | `/farmer/home` | `safe` | — | `[data-voice-target="nav-farmer-home"]` |
| `nav.farmer.farm` | Open My Farm | Farmer | `/farmer/farm` | `safe` | — | `[data-voice-target="nav-farmer-farm"]` |
| `nav.farmer.find_land` | Open Find Land | Farmer | `/farmer/find-land` | `safe` | — | `[data-voice-target="nav-farmer-find-land"]` |
| `nav.farmer.market` | Open Market & Mandi | Farmer | `/farmer/market` | `safe` | — | `[data-voice-target="nav-farmer-market"]` |
| `nav.farmer.me` | Open Me & Settings | Farmer | `/farmer/me` | `safe` | — | `[data-voice-target="nav-farmer-me"]` |
| `farm.add_parcel` | Add a farm parcel | Farmer | `/farmer/farm` | `safe` | — | `[data-voice-target="farm-add-parcel"]` |
| `farm.open_soil_check` | Start soil intelligence check | Farmer | `/farmer/farm?tool=soil` | `safe` | Parcel | `[data-voice-target="farm-tool-soil"]` |
| `farm.open_crop_advice` | Check which crop to grow | Farmer | `/farmer/farm?tool=crops` | `safe` | Parcel | `[data-voice-target="farm-tool-crops"]` |
| `farm.open_cost_profit` | Open Cost to Profit calculator | Farmer | `/farmer/farm?tool=cost` | `safe` | Parcel | `[data-voice-target="farm-tool-cost"]` |
| `farm.toggle_rain_fails` | Check what happens if rain fails | Farmer | `/farmer/farm?tool=cost` | `safe` | Parcel | `[data-voice-target="farm-rain-fails-toggle"]` |
| `farm.open_disease_check` | Check crop leaf disease | Farmer | `/farmer/farm?tool=health` | `safe` | Parcel | `[data-voice-target="farm-tool-health"]` |
| `farm.open_diary` | Open farm diary and expenses | Farmer | `/farmer/farm?tool=diary` | `safe` | Parcel | `[data-voice-target="farm-tool-diary"]` |
| `farm.log_diary_entry` | Record expense/revenue/diary entry | Farmer | `/farmer/farm?tool=diary` | `safe` | Parcel | `[data-voice-target="diary-save-btn"]` |
| `farm.open_schemes` | View government schemes & MSP | Farmer | `/farmer/farm?tool=schemes` | `safe` | Parcel | `[data-voice-target="farm-tool-schemes"]` |
| `farm.open_satellite_iot` | Open Satellite NDVI & IoT sensors | Farmer | `/farmer/farm?tool=phase3` | `safe` | Parcel | `[data-voice-target="farm-tool-phase3"]` |
| `farm.lease_out_part` | Lease out part of this land | Farmer | `/farmer/farm` | `safe` | Parcel | `[data-voice-target="farm-lease-out-btn"]` |
| `market.open_mandi_prices` | Check mandi prices | Farmer | `/farmer/market` | `safe` | — | `[data-voice-target="market-mandi-section"]` |
| `market.create_produce_listing` | List harvested produce for sale | Farmer | `/farmer/market` | `confirm` | — | `[data-voice-target="market-post-lot-btn"]` |
| `market.confirm_seller_payment` | Confirm payment received | Farmer | `/farmer/market` | `voice_blocked` | Tap required | `[data-voice-target="market-confirm-payment-btn"]` |
| `seeker.send_interest` | Send land interest card | Farmer | `/farmer/find-land` | `confirm` | — | `[data-voice-target="seeker-send-interest-btn"]` |
| `seeker.toggle_caretaker` | Toggle caretaker availability | Farmer | `/farmer/find-land` | `safe` | — | `[data-voice-target="seeker-caretaker-toggle"]` |
| `nav.owner.home` | Open Landowner Home | Landowner | `/owner/home` | `safe` | — | `[data-voice-target="nav-owner-home"]` |
| `nav.owner.land` | Open My Land | Landowner | `/owner/land` | `safe` | — | `[data-voice-target="nav-owner-land"]` |
| `nav.owner.offers` | Open Offers & Deals | Landowner | `/owner/offers` | `safe` | — | `[data-voice-target="nav-owner-offers"]` |
| `nav.owner.messages` | Open Owner Messages | Landowner | `/owner/messages` | `safe` | — | `[data-voice-target="nav-owner-messages"]` |
| `nav.owner.me` | Open Me & Settings | Landowner | `/owner/me` | `safe` | — | `[data-voice-target="nav-owner-me"]` |
| `owner.create_land_listing` | Create or publish land listing | Landowner | `/owner/land` | `safe` | — | `[data-voice-target="owner-add-parcel-btn"]` |
| `owner.change_visibility` | Change parcel visibility | Landowner | `/owner/land` | `confirm` | — | `[data-voice-target="owner-visibility-controls"]` |
| `owner.run_land_audit` | Run Remote Land Audit | Landowner | `/owner/land?tool=audit` | `safe` | — | `[data-voice-target="owner-run-audit-btn"]` |
| `owner.compare_bids` | Compare silent bids | Landowner | `/owner/offers` | `safe` | — | `[data-voice-target="owner-bids-list"]` |
| `owner.shortlist_bid` | Shortlist a bid | Landowner | `/owner/offers` | `confirm` | — | `[data-voice-target="owner-bid-shortlist-btn"]` |
| `owner.reject_bid` | Reject a bid | Landowner | `/owner/offers` | `confirm` | — | `[data-voice-target="owner-bid-reject-btn"]` |
| `owner.accept_bid` | Accept bid in principle | Landowner | `/owner/offers` | `confirm` | — | `[data-voice-target="owner-bid-accept-btn"]` |
| `owner.confirm_agreement` | Accept and sign final agreement | Landowner, Company | `/owner/offers` | `voice_blocked` | Tap required | `[data-voice-target="owner-confirm-agreement-btn"]` |
| `owner.send_message` | Send message to partner | Landowner, Company | `/owner/messages` | `confirm` | Message readback | `[data-voice-target="chat-send-btn"]` |
| `nav.company.overview` | Open Company Overview | Company | `/company/overview` | `safe` | — | `[data-voice-target="nav-company-overview"]` |
| `nav.company.discover` | Open Discover Land | Company | `/company/discover` | `safe` | — | `[data-voice-target="nav-company-discover"]` |
| `nav.company.deals` | Open Company Bids & Deals | Company | `/company/deals` | `safe` | Verified KYB | `[data-voice-target="nav-company-deals"]` |
| `nav.company.procurement` | Open Procurement & Orders | Company | `/company/procurement` | `safe` | Verified KYB | `[data-voice-target="nav-company-procurement"]` |
| `nav.company.verification` | Open Company Verification | Company | `/company/verification` | `safe` | — | `[data-voice-target="nav-company-verification"]` |
| `nav.company.messages` | Open Company Messages | Company | `/company/messages` | `safe` | — | `[data-voice-target="nav-company-messages"]` |
| `nav.company.me` | Open Me & Settings | Company | `/company/me` | `safe` | — | `[data-voice-target="nav-company-me"]` |
| `company.submit_verification` | Submit company KYB verification | Company | `/company/verification` | `confirm` | — | `[data-voice-target="company-submit-kyb-btn"]` |
| `company.send_bid` | Submit confidential silent bid | Company | `/company/discover` | `confirm` | Verified KYB, Online | `[data-voice-target="company-submit-bid-btn"]` |
| `company.place_produce_order` | Place produce order | Company | `/company/procurement` | `confirm` | Verified KYB, Online | `[data-voice-target="company-place-order-btn"]` |
| `company.confirm_payment` | Confirm final order payment | Company | `/company/procurement` | `voice_blocked` | Tap required | `[data-voice-target="company-confirm-payment-btn"]` |
| `me.open_what_mitra_did` | View What Mitra did | Farmer, Landowner, Company | `/farmer/me` | `safe` | — | `[data-voice-target="me-what-mitra-did"]` |
| `me.enter_otp` | Enter or verify OTP | Farmer, Landowner, Company, Onboarding | Current | `voice_blocked` | Tap required | `input[inputmode="numeric"]` |
| `me.export_data` | Export my data (JSON) | Farmer, Landowner, Company | `/farmer/me` | `safe` | — | `[data-voice-target="me-export-data-btn"]` |
| `me.delete_account` | Request account deletion | Farmer, Landowner, Company | `/farmer/me` | `confirm` | — | `[data-voice-target="me-delete-account-btn"]` |
| `me.sign_out` | Sign out | Farmer, Landowner, Company, Admin | `/farmer/me` | `confirm` | — | `[data-voice-target="me-sign-out-btn"]` |
| `app.open_admin` | Open Admin Console | Farmer, Landowner, Company, Admin | `/admin` | `safe` | Admin Claim | `[data-voice-target="me-open-admin-btn"]` |
