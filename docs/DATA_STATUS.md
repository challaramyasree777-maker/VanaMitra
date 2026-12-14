# VanaMitra Data & Model Honesty Status

## 1. Live External Connectors (Tested in Session)
| Connector | Observed Status | Details | Fallback Ladder |
|---|---|---|---|
| **Open-Meteo Weather** | `LIVE` | 48h hourly + 7d daily forecast, heatwave/heavy rain alerts | `LIVE -> CACHED -> UNAVAILABLE` (no `SAMPLE`) |
| **Agmarknet / data.gov.in** | `LIVE` | 30 live Karnataka mandi records returned with `DATA_GOV_IN_API_KEY` | `LIVE -> CACHED -> SAMPLE` |
| **Copernicus Sentinel-2 L2A** | `LIVE` | 10m NDVI + SCL cloud mask (`0%` masked) with `COPERNICUS_CLIENT_ID`/`SECRET` | `LIVE -> CACHED -> UNAVAILABLE` (real accounts) |
| **ISRIC SoilGrids v2.0** | `UNAVAILABLE` (upstream timeout/503) | Handled cleanly via `unavailableReasonCode` alongside AI Visual & Lab SHC cards | `LIVE -> CACHED -> UNAVAILABLE` |
| **OpenStreetMap / Leaflet** | `LIVE` | Parcel maps & nearby services with `© OpenStreetMap contributors` attribution | `LIVE -> CACHED` |

## 2. Kaggle Datasets (`data/manifest.json`)
- `akshatgupta7/crop-yield-in-indian-states-dataset` (`CC BY-SA 4.0`, 487,518 bytes) — `DOWNLOADED`
- `atharvaingle/crop-recommendation-dataset` (`Apache 2.0`, 65,234 bytes) — `DOWNLOADED`
- `thammuio/all-agriculture-related-datasets-for-india` (`Apache 2.0`, 27,252 bytes) — `DOWNLOADED`
- `thegoanpanda/rice-crop-diseases` (`MIT`, 4,751,659 bytes) — `DOWNLOADED`

## 3. Curated Crop Knowledge & ML Model Status
- **Curated Crops**: `data/curated/crops.2026.json` (`32` Indian crops with ICAR / CACP 2025–26 MSP & source URLs).
- **Local Crop Disease ML (`scripts/ml/train_crop_disease.py`)**: `NOT_TRAINED` (honest status: local Python 3.11.9 lacks `torch`, `torchvision`, `PIL`, `sklearn`, `numpy` and GPU). Production leaf inspection uses Gemini Vision (`AI ESTIMATE`) with KVK helpline (`1800-180-1551`) escalation.

