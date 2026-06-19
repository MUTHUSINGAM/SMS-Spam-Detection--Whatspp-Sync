import os
import time
import json
import uuid
from typing import Dict, List, Optional
from datetime import datetime
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Form, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel
import joblib

app = FastAPI(title="SMS Spam Detection API")

# Enable CORS for frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")

# Global variables for loaded models
vectorizer = None
models = {}
model_metrics = {}

# Keep track of active websocket connections
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        print(f"New client connected. Active connections: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            print(f"Client disconnected. Active connections: {len(self.active_connections)}")

    async def broadcast(self, message: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception as e:
                print(f"Error sending message to client: {e}")

manager = ConnectionManager()

def load_models():
    """Loads vectorized models and metrics from disk."""
    global vectorizer, models, model_metrics
    try:
        vectorizer_path = os.path.join(MODELS_DIR, "vectorizer.joblib")
        if os.path.exists(vectorizer_path):
            vectorizer = joblib.load(vectorizer_path)
            print("Loaded TF-IDF Vectorizer.")
        else:
            print("Vectorizer file not found. Please run train.py first.")
            return False

        model_names = [
            "Naive Bayes",
            "Logistic Regression",
            "Support Vector Machine",
            "Random Forest",
            "Gradient Boosting",
            "Ensemble (Voting)"
        ]

        for name in model_names:
            filename = name.lower().replace(" ", "_").replace("(", "").replace(")", "") + ".joblib"
            path = os.path.join(MODELS_DIR, filename)
            if os.path.exists(path):
                models[name] = joblib.load(path)
                print(f"Loaded model: {name}")
            else:
                print(f"Model file not found for {name}.")

        metrics_path = os.path.join(MODELS_DIR, "metrics.json")
        if os.path.exists(metrics_path):
            with open(metrics_path, "r") as f:
                model_metrics = json.load(f)
            print("Loaded model metrics.")
        return True
    except Exception as e:
        print(f"Error loading models: {e}")
        return False

# Initialize models on startup
@app.on_event("startup")
def startup_event():
    load_models()

# Request schemas
class PredictRequest(BaseModel):
    text: str
    model_name: str = "all"  # "all" or specific model name

class SimulateRequest(BaseModel):
    sender: str
    text: str

@app.get("/api/status")
def get_status():
    """Returns whether models are loaded and trained."""
    loaded = len(models) > 0 and vectorizer is not None
    return {
        "status": "ready" if loaded else "training_required",
        "loaded_models": list(models.keys()),
        "vectorizer_loaded": vectorizer is not None
    }

@app.get("/api/models")
def get_models():
    """Returns comparative metrics for all trained models."""
    if not model_metrics:
        # Try to reload just in case
        load_models()
        if not model_metrics:
            raise HTTPException(status_code=503, detail="Models have not been trained yet. Please run train.py.")
    return model_metrics

def make_prediction(text: str, model_name: str) -> dict:
    """Helper to predict spam/ham for a given model name."""
    if vectorizer is None:
        raise ValueError("Vectorizer is not loaded.")
        
    vec_text = vectorizer.transform([text])
    
    if model_name not in models:
        raise ValueError(f"Model {model_name} is not loaded.")
        
    model = models[model_name]
    
    # Run prediction
    pred = model.predict(vec_text)[0]
    label = "spam" if pred == 1 else "ham"
    
    # Get probability confidence if available
    confidence = 0.5
    if hasattr(model, "predict_proba"):
        probs = model.predict_proba(vec_text)[0]
        confidence = float(probs[1]) if pred == 1 else float(probs[0])
        
    return {
        "label": label,
        "confidence": confidence,
        "raw_prob_spam": float(probs[1]) if hasattr(model, "predict_proba") else (1.0 if pred == 1 else 0.0)
    }

@app.post("/api/predict")
def predict(request: PredictRequest):
    """Predicts SMS classification using the requested model or all models."""
    if not models or vectorizer is None:
        raise HTTPException(status_code=503, detail="Models are not loaded. Run train.py first.")
        
    cleaned_text = request.text.lower().strip()
    
    if request.model_name == "all":
        results = {}
        for name in models.keys():
            try:
                results[name] = make_prediction(cleaned_text, name)
            except Exception as e:
                results[name] = {"error": str(e)}
        return {
            "text": request.text,
            "results": results
        }
    else:
        if request.model_name not in models:
            raise HTTPException(status_code=400, detail=f"Model '{request.model_name}' not found. Available models: {list(models.keys())}")
        try:
            res = make_prediction(cleaned_text, request.model_name)
            return {
                "text": request.text,
                "model": request.model_name,
                "prediction": res
            }
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

async def process_and_broadcast_message(sender: str, text: str):
    """Processes an incoming message with all models and broadcasts to all WebSocket clients."""
    if not models or vectorizer is None:
        print("Warning: Received message but models are not loaded.")
        return
        
    cleaned_text = text.lower().strip()
    results = {}
    
    # Get prediction from all models
    for name in models.keys():
        try:
            results[name] = make_prediction(cleaned_text, name)
        except Exception as e:
            results[name] = {"error": str(e)}
            
    # Send via WebSocket
    payload = {
        "id": str(uuid.uuid4()),
        "sender": sender,
        "text": text,
        "predictions": results,
        "timestamp": datetime.utcnow().isoformat()
    }
    
    print(f"Broadcasting message from {sender}: {text[:30]}...")
    await manager.broadcast(payload)

@app.post("/api/simulate-sms")
async def simulate_sms(request: SimulateRequest, background_tasks: BackgroundTasks):
    """API endpoint to manually simulate an incoming SMS."""
    background_tasks.add_task(process_and_broadcast_message, request.sender, request.text)
    return {"status": "message_queued", "sender": request.sender, "text": request.text}

@app.post("/api/webhook/twilio")
async def twilio_webhook(
    background_tasks: BackgroundTasks,
    From: str = Form(...),
    Body: str = Form(...),
    To: str = Form(None)
):
    """Webhook for Twilio SMS. Processes message, notifies dashboard, and returns TwiML."""
    print(f"Twilio Webhook: Received SMS from {From}: {Body}")
    
    # Process message in background to avoid blocking Twilio response
    background_tasks.add_task(process_and_broadcast_message, From, Body)
    
    # Respond with empty TwiML response (or automated reply)
    twiml_response = """<?xml version="1.0" encoding="UTF-8"?>
<Response>
    <!-- Twilio message logged and processed -->
</Response>"""
    return Response(content=twiml_response, media_type="application/xml")

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket endpoint for dashboard client updates."""
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive, listen for any messages from client (if any)
            data = await websocket.receive_text()
            # If client sends a ping, we can pong
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        print(f"WebSocket error: {e}")
        manager.disconnect(websocket)

if __name__ == "__main__":
    import uvicorn
    # Load models before running server
    load_models()
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
