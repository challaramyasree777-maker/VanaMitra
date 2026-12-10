# VanaMitra Data & Model Licenses

All external datasets and APIs used by VanaMitra are listed below with exact licenses and attribution requirements.

| Source / Dataset | Purpose | License / Terms | Attribution / Notes |
|---|---|---|---|
| **Open-Meteo** (`api.open-meteo.com`) | 48h hourly & 7d daily parcel weather | CC BY 4.0 (non-commercial) / API terms | No `SAMPLE` fallback (`LIVE -> CACHED -> UNAVAILABLE`). |
| **ISRIC SoilGrids** (`rest.isric.org`) | 250m regional soil pH, clay/sand/silt, organic carbon | CC BY 4.0 | Displayed alongside AI Visual & Lab Soil Health Card. |
| **Agmarknet / data.gov.in** | Daily mandi modal/min/max crop prices | Government Open Data License – India (GODL) | Requires `DATA_GOV_IN_API_KEY`; cached with `arrivalDate`. |
| **CEDA Ashoka Agmarknet** (`ceda.ashoka.edu.in`) | Optional monthly historical mandi baselines | Open Academic / Attribution | Optional key `CEDA_API_KEY`. |
| **Copernicus Data Space (Sentinel-2 L2A)** | Parcel NDVI time series & SCL cloud mask | Copernicus Sentinel Data Terms (Free & Open) | No `SAMPLE` fallback for real accounts (`LIVE -> CACHED -> UNAVAILABLE`). |
| **OpenStreetMap / Nominatim / Leaflet** | Parcel boundary mapping & reverse geocoding | ODbL 1.0 (OSM) / BSD-2-Clause (Leaflet) | `© OpenStreetMap contributors` attribution shown on maps. |
| **Kaggle: `akshatgupta7/crop-yield-in-indian-states-dataset`** | Historical Indian state crop yield calibration | CC BY-SA 4.0 | Recorded in `data/manifest.json`. |
| **Kaggle: `atharvaingle/crop-recommendation-dataset`** | Soil N/P/K/pH & rainfall suitability ranges | Apache 2.0 | Recorded in `data/manifest.json`. |
| **Kaggle: `thammuio/all-agriculture-related-datasets-for-india`** | Indian agricultural price & production baselines | Apache 2.0 | Recorded in `data/manifest.json`. |
| **Kaggle: `thegoanpanda/rice-crop-diseases`** | Rice leaf disease taxonomy & ML training archive | MIT | Recorded in `data/manifest.json`. |

