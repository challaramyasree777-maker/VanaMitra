# VanaMitra Voice Action Catalogue

Generated from `src/voice/actions.ts` (65 registered actions).

| Action ID | Modes | Route | Risk | Requires Parcel | Show Me | Default Label |
|---|---|---|---|---|---|---|
| `app.help_options` | farmer, landowner, company, onboarding, admin | `` | `safe` | No | No | Show what I can do here |
| `app.explain_screen` | farmer, landowner, company, onboarding, admin | `` | `safe` | No | No | Read and explain this screen |
| `app.go_back` | farmer, landowner, company, onboarding, admin | `` | `safe` | No | No | Go back |
| `app.set_language` | farmer, landowner, company, onboarding, admin | `` | `safe` | No | No | Change app language |
| `app.switch_mode` | farmer, landowner, company, admin | `` | `safe` | No | No | Switch mode |
| `app.add_mode` | farmer, landowner, company | `` | `confirm` | No | No | Add another mode to my account |
| `app.open_ask_mitra` | farmer, landowner, company | `/farmer/home` | `safe` | No | No | Open Ask Mitra agronomy Q&A |
| `app.call_helpline` | farmer, landowner, company, admin | `` | `safe` | No | No | Call Kisan Helpline or escalate to expert |
| `app.toggle_high_contrast` | farmer, landowner, company, onboarding | `` | `safe` | No | No | Toggle high contrast sunlight mode |
| `app.toggle_low_data` | farmer, landowner, company | `` | `safe` | No | No | Toggle low data mode |
| `onboarding.try_demo` | onboarding | `/farmer/home` | `safe` | No | No | Try Demo Mode |
| `onboarding.continue` | onboarding | `` | `safe` | No | No | Continue onboarding |
| `onboarding.skip_intro` | onboarding | `` | `safe` | No | No | Skip intro slides |
| `nav.farmer.home` | farmer | `/farmer/home` | `safe` | No | No | Open Farmer Home |
| `nav.farmer.farm` | farmer | `/farmer/farm` | `safe` | No | No | Open My Farm |
| `nav.farmer.find_land` | farmer | `/farmer/offers` | `safe` | No | No | Open Land Offers |
| `nav.farmer.market` | farmer | `/farmer/ledger` | `safe` | No | No | Open Ledger & Mandi |
| `nav.farmer.me` | farmer | `/farmer/me` | `safe` | No | No | Open Me & Settings |
| `farm.add_parcel` | farmer | `/farmer/farm` | `safe` | No | Yes | Add a farm parcel |
| `farm.open_soil_check` | farmer | `/farmer/farm?tool=soil` | `safe` | Yes | Yes | Start soil intelligence check |
| `farm.open_crop_advice` | farmer | `/farmer/ledger?tab=grow` | `safe` | Yes | No | Check which crop to grow |
| `farm.open_cost_profit` | farmer | `/farmer/ledger?tab=grow` | `safe` | Yes | No | Open Cost to Profit calculator |
| `farm.toggle_rain_fails` | farmer | `/farmer/ledger?tab=grow` | `safe` | Yes | No | Check what happens if rain fails |
| `farm.open_disease_check` | farmer | `/farmer/farm?tool=health` | `safe` | Yes | Yes | Check crop leaf disease |
| `farm.open_diary` | farmer | `/farmer/ledger?tab=books` | `safe` | Yes | No | Open farm diary and expenses |
| `farm.log_diary_entry` | farmer | `/farmer/ledger?tab=books` | `safe` | Yes | No | Record a farm expense, revenue, or diary entry |
| `farm.open_schemes` | farmer | `/farmer/farm?tool=schemes` | `safe` | Yes | No | View government schemes and MSP |
| `farm.open_satellite` | farmer | `/farmer/farm?tool=phase3` | `safe` | Yes | No | Open Satellite NDVI and FPO tools |
| `farm.lease_out_part` | farmer | `/farmer/farm` | `safe` | Yes | Yes | Lease out part of this land |
| `market.open_mandi_prices` | farmer | `/farmer/ledger?tab=books` | `safe` | No | No | Check mandi prices |
| `market.create_produce_listing` | farmer | `/farmer/ledger?tab=books` | `confirm` | No | Yes | List harvested produce for sale |
| `market.confirm_seller_payment` | farmer | `/farmer/ledger?tab=books` | `voice_blocked` | No | No | Confirm payment received |
| `seeker.send_interest` | farmer | `/farmer/offers` | `confirm` | No | Yes | Send land interest card |
| `seeker.toggle_caretaker` | farmer | `/farmer/offers` | `safe` | No | No | Toggle caretaker availability |
| `nav.owner.home` | landowner | `/landowner/home` | `safe` | No | No | Open Landowner Home |
| `nav.owner.land` | landowner | `/landowner/land` | `safe` | No | No | Open My Land |
| `nav.owner.offers` | landowner | `/landowner/offers` | `safe` | No | No | Open Offers & Deals |
| `nav.owner.messages` | landowner | `/landowner/offers?tab=messages` | `safe` | No | No | Open Owner Messages |
| `nav.owner.me` | landowner | `/landowner/me` | `safe` | No | No | Open Me & Settings |
| `owner.create_land_listing` | landowner | `/landowner/land` | `safe` | No | Yes | Create or publish a land listing |
| `owner.change_visibility` | landowner | `/landowner/land` | `confirm` | No | No | Change parcel visibility |
| `owner.run_land_audit` | landowner | `/landowner/land?tool=audit` | `safe` | No | No | Run Remote Land Audit |
| `owner.compare_bids` | landowner | `/landowner/offers` | `safe` | No | No | Compare silent bids |
| `owner.shortlist_bid` | landowner | `/landowner/offers` | `confirm` | No | No | Shortlist a bid |
| `owner.reject_bid` | landowner | `/landowner/offers` | `confirm` | No | No | Reject a bid |
| `owner.accept_bid` | landowner | `/landowner/offers` | `confirm` | No | No | Accept bid in principle |
| `owner.confirm_agreement` | landowner, company | `/landowner/offers` | `voice_blocked` | No | No | Accept and sign final agreement |
| `owner.send_message` | landowner, company | `/landowner/offers?tab=messages` | `confirm` | No | No | Send message to partner |
| `nav.company.overview` | company | `/company/home` | `safe` | No | No | Open Company Home |
| `nav.company.discover` | company | `/company/find-land` | `safe` | No | No | Open Find Land |
| `nav.company.deals` | company | `/company/offers` | `safe` | No | No | Open Company Offers & Deals |
| `nav.company.procurement` | company | `/company/orders` | `safe` | No | No | Open Orders & Procurement |
| `nav.company.verification` | company | `/company/profile` | `safe` | No | No | Open Company Profile |
| `nav.company.messages` | company | `/company/offers?tab=messages` | `safe` | No | No | Open Company Messages |
| `nav.company.me` | company | `/company/profile` | `safe` | No | No | Open Company Profile |
| `company.submit_verification` | company | `/company/profile` | `confirm` | No | Yes | Run automated company document check |
| `company.send_bid` | company | `/company/find-land` | `confirm` | No | Yes | Submit confidential silent bid |
| `company.place_produce_order` | company | `/company/orders` | `confirm` | No | No | Place produce order |
| `company.confirm_payment` | company | `/company/orders` | `voice_blocked` | No | No | Confirm final order payment |
| `me.open_what_mitra_did` | farmer, landowner, company | `/farmer/me` | `safe` | No | No | View What Mitra did |
| `me.enter_otp` | farmer, landowner, company, onboarding | `` | `voice_blocked` | No | No | Enter or verify OTP |
| `me.export_data` | farmer, landowner, company | `/farmer/me` | `safe` | No | No | Export my data (JSON) |
| `me.delete_account` | farmer, landowner, company | `/farmer/me` | `confirm` | No | No | Request account deletion |
| `me.sign_out` | farmer, landowner, company, admin | `/farmer/me` | `confirm` | No | No | Sign out |
| `app.open_admin` | farmer, landowner, company, admin | `/system` | `safe` | No | No | Open System Console |
