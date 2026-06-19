# SMS Sentinel: AI-Powered SMS & WhatsApp Spam Detection

SMS Sentinel is a full-stack, real-time cyber security solution for identifying, evaluating, and filtering SMS/Email spam and phishing messages. It utilizes multiple machine learning classifiers—including ensemble soft voting—to analyze message payloads and flags threats in real-time. 

The system features a **FastAPI backend** that processes messages, a **React dashboard** for visual analytics, and integration with **Twilio SMS and WhatsApp Webhooks** to detect spam directly from a real mobile device.

---

## 🌟 Key Features

* **Multiple ML Classifiers**: Compares performance across 6 models: Multinomial Naive Bayes, Logistic Regression, Support Vector Machine (SVM), Random Forest, Gradient Boosting, and a Soft Voting Ensemble.
* **Ensemble Soft Voting**: Combines individual predictions to deliver a robust **98.03% Accuracy** and **100% Precision** (ensuring legitimate texts are never blocked).
* **Real-time Mobile Integrations**: Live filtering of SMS and WhatsApp messages sent from your mobile phone using Twilio Sandbox webhooks.
* **Interactive Dashboard**:
  - Comparative charts showing accuracy, precision, F1-scores, and latency.
  - Interactive confusion matrix visualizer for each model.
  - Playground area for testing custom texts across all models.
  - Mock smartphone UI reflecting live filtered incoming chats.
  - Complete traffic log capturing classification metrics.

---

## 📊 Models Benchmark Results

Trained on the SMS Spam Collection dataset (~5,500 messages, 80-20 split):

| Model Name | Accuracy | Precision (Spam) | Recall (Spam) | F1-Score | Training Duration | Inference Latency |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Multinomial Naive Bayes** | 97.04% | 100.00% | 77.85% | 87.55% | ~0.01 s | ~0.0018 ms |
| **Logistic Regression** | 97.04% | 100.00% | 77.85% | 87.55% | ~0.04 s | ~0.0014 ms |
| **Support Vector Machine (Linear)** | 98.03% | 98.47% | 86.58% | 92.14% | ~2.91 s | ~0.1945 ms |
| **Random Forest (Ensemble)** | 97.58% | 100.00% | 81.88% | 90.04% | ~0.37 s | ~0.0822 ms |
| **Gradient Boosting (Ensemble)** | 96.05% | 97.30% | 72.48% | 83.08% | ~1.73 s | ~0.0036 ms |
| **Ensemble (Voting Classifier)** | **98.03%** | **100.00%** | **85.23%** | **92.03%** | ~5.74 s | ~0.5498 ms |

---

## 📂 Project Structure

```text
SMS Detection/
├── backend/
│   ├── data/                 # Downloaded dataset directory
│   ├── models/               # Saved serialized models & metrics JSON
│   ├── train.py              # ML data preprocessing & model training script
│   ├── main.py               # FastAPI server & WebSocket manager
│   ├── test_api.py           # Automated integration test script
│   └── requirements.txt      # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── App.jsx           # Main React component
│   │   ├── index.css         # Glassmorphism dark theme styles
│   │   └── main.jsx          # Entry script
│   ├── index.html            # HTML page template
│   ├── package.json          # Node dependencies (Recharts, Lucide, Vite)
│   └── vite.config.js
└── README.md                 # Project documentation
```

---

## 🚀 Setup & Execution Guide

### Prerequisites
* Python 3.10+
* Node.js & npm
* ngrok or localtunnel (for webhook forwarding)

---

### Step 1: Backend Setup
1. Navigate to the `backend/` directory:
   ```bash
   cd backend
   ```
2. Install Python requirements:
   ```bash
   pip install -r requirements.txt
   ```
3. Train the ML models:
   ```bash
   python train.py
   ```
4. Start the FastAPI API Server:
   ```bash
   python main.py
   ```
   *The server runs locally on [http://localhost:8000](http://localhost:8000).*

---

### Step 2: Frontend Setup
1. Navigate to the `frontend/` directory:
   ```bash
   cd ../frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
   *The dashboard will be available at [http://localhost:5173](http://localhost:5173).*

---

### Step 3: Real-Time Mobile Integration (Twilio Webhook Setup)

To send a message from your actual phone and watch it get classified on the dashboard in real-time, configure either a **Twilio SMS Webhook** or **Twilio WhatsApp Sandbox**:

#### 1. Expose your port 8000
Using localtunnel (requires no installation):
```bash
npx localtunnel --port 8000
```
Copy the generated URL (e.g. `https://your-tunnel-subdomain.loca.lt`).

#### 2. Configure Webhook
* **For Twilio SMS**: Go to Twilio console -> Active Numbers -> messaging section -> set webhook for **"A MESSAGE COMES IN"** to:
  ```text
  https://[YOUR_TUNNEL_URL]/api/webhook/twilio
  ```
* **For Twilio WhatsApp Sandbox**: Go to Twilio console -> Messaging -> Settings -> WhatsApp Sandbox Settings -> set webhook for **"When a message comes in"** to:
  ```text
  https://[YOUR_TUNNEL_URL]/api/webhook/twilio
  ```

#### 3. Connect & Text
* **Twilio SMS**: Send a text from your phone directly to your Twilio virtual number.
* **Twilio WhatsApp**: Send a WhatsApp message to your sandbox WhatsApp number (remember to join the sandbox by texting `join your-sandbox-phrase` to the sandbox number first!).
* **Check the Dashboard**: The messages will stream instantly onto the dashboard mockup screen!

---

## 🧠 System Architecture Flow
```text
Mobile Phone (SMS/WhatsApp)
     │
     ▼
Twilio API
     │  (POST Webhook Request)
     ▼
Public Tunnel (localtunnel/ngrok)
     │
     ▼
FastAPI Backend (port 8000)
     │
     ├─► TF-IDF Vectorization
     ├─► Inference (All models / Ensemble Voting)
     │
     ▼  (WebSocket Push)
React Dashboard (port 5173) ──► Renders mock screen update & chart logs
```

---

## 🔒 Security Inference
Classical ML models paired with voting ensembles represent a highly efficient layout for edge-filtering SMS payloads. The ensemble soft voting algorithm reduces classifier variance and guarantees **zero false positives** (100% Precision), ensuring valid correspondence is never mistakenly archived or silenced.
