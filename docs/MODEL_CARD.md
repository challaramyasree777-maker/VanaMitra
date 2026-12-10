# VanaMitra Crop Disease Model Card

## Local Custom Classifier (`scripts/ml/train_crop_disease.py`)
- **Status**: `NOT_TRAINED` (honest status: local Python environment has Python 3.11.9 without `torch`, `torchvision`, `PIL`, `sklearn`, or `numpy`, and no local GPU).
- **Training Dataset**: `thegoanpanda/rice-crop-diseases` (MIT License, 4,751,659 bytes, downloaded to `data/raw/kaggle/thegoanpanda__rice-crop-diseases.zip`, recorded in `data/manifest.json`).
- **Evaluation Metrics**: None recorded locally (`NOT_TRAINED`). Zero fabricated numbers.
- **Reproducibility**: Run `pip install torch torchvision scikit-learn pillow numpy` (in an isolated venv/Colab) and execute `python scripts/ml/train_crop_disease.py`.

## Production Crop Leaf Inspection Path (Active)
- **Model**: Gemini Vision (`analyzeCropDiseaseWithGemini` in `server/services/geminiService.ts`) using models discovered at runtime via `ai.models.list()`.
- **Data Honesty Badge**: Every leaf inspection result is badged `AI_ESTIMATE` (`AI ESTIMATE`) with confidence, plain-language warning, and zero unverified chemical dosage invention.
- **Safety Escalation**: Low-confidence detections or high-risk pesticide queries escalate automatically to KVK Helpline (`1800-180-1551`) and `ExpertTicket` triage.

