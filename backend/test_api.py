import requests
import json
import sys

API_URL = "http://localhost:8000"

def test_backend():
    print("=== STARTING BACKEND INTEGRATION TESTS ===")
    
    # 1. Test /api/status
    try:
        status_res = requests.get(f"{API_URL}/api/status")
        if status_res.status_code != 200:
            print(f"[FAIL] /api/status returned status code {status_res.status_code}")
            sys.exit(1)
        
        status_data = status_res.json()
        print(f"[PASS] /api/status: {json.dumps(status_data)}")
        if status_data.get("status") != "ready":
            print("[FAIL] Backend status is not 'ready'. Ensure train.py has completed successfully.")
            sys.exit(1)
    except Exception as e:
        print(f"[FAIL] Failed to connect to /api/status. Is the FastAPI server running on port 8000? Error: {e}")
        sys.exit(1)

    # 2. Test /api/models
    models_res = requests.get(f"{API_URL}/api/models")
    if models_res.status_code != 200:
        print(f"[FAIL] /api/models returned status code {models_res.status_code}")
        sys.exit(1)
    
    models_data = models_res.json()
    print(f"[PASS] /api/models returned metrics for {len(models_data)} models.")
    required_models = ["Naive Bayes", "Logistic Regression", "Support Vector Machine", "Random Forest", "Gradient Boosting", "Ensemble (Voting)"]
    for model in required_models:
        if model not in models_data:
            print(f"[FAIL] Metric for model '{model}' is missing.")
            sys.exit(1)
        # Check metric keys
        metrics = models_data[model]
        required_keys = ["accuracy", "precision", "recall", "f1_score", "training_time_sec", "avg_inference_ms", "confusion_matrix"]
        for key in required_keys:
            if key not in metrics:
                print(f"[FAIL] Metric key '{key}' is missing in model '{model}'.")
                sys.exit(1)
    print("[PASS] Model metrics verified successfully.")

    # 3. Test /api/predict (Single Ham prediction)
    ham_text = "Hey, are you free for a call tonight?"
    predict_res = requests.post(
        f"{API_URL}/api/predict",
        json={"text": ham_text, "model_name": "Ensemble (Voting)"}
    )
    if predict_res.status_code != 200:
        print(f"[FAIL] /api/predict (Ham) returned status code {predict_res.status_code}")
        sys.exit(1)
    
    ham_data = predict_res.json()
    print(f"[PASS] Predict Ham Response: {json.dumps(ham_data)}")
    if ham_data["prediction"]["label"] != "ham":
        print(f"[FAIL] Expected 'ham' for text: '{ham_text}' but got '{ham_data['prediction']['label']}'")
        sys.exit(1)
    print(f"[PASS] Ham prediction correct. Confidence: {ham_data['prediction']['confidence']:.2f}")

    # 4. Test /api/predict (Single Spam prediction)
    spam_text = "CONGRATULATIONS! You won a free iPhone 14. Claim now! Click here to redeem."
    predict_res = requests.post(
        f"{API_URL}/api/predict",
        json={"text": spam_text, "model_name": "Ensemble (Voting)"}
    )
    if predict_res.status_code != 200:
        print(f"[FAIL] /api/predict (Spam) returned status code {predict_res.status_code}")
        sys.exit(1)
    
    spam_data = predict_res.json()
    print(f"[PASS] Predict Spam Response: {json.dumps(spam_data)}")
    if spam_data["prediction"]["label"] != "spam":
        print(f"[FAIL] Expected 'spam' for text: '{spam_text}' but got '{spam_data['prediction']['label']}'")
        sys.exit(1)
    print(f"[PASS] Spam prediction correct. Confidence: {spam_data['prediction']['confidence']:.2f}")

    # 5. Test /api/predict (All models parallel prediction)
    all_res = requests.post(
        f"{API_URL}/api/predict",
        json={"text": spam_text, "model_name": "all"}
    )
    if all_res.status_code != 200:
        print(f"[FAIL] /api/predict (All) returned status code {all_res.status_code}")
        sys.exit(1)
    
    all_data = all_res.json()
    if len(all_data["results"]) != len(required_models):
        print(f"[FAIL] Expected {len(required_models)} results in parallel prediction but got {len(all_data['results'])}")
        sys.exit(1)
    print("[PASS] Parallel predictions across all models verified.")

    print("\n=== ALL TESTS PASSED SUCCESSFULLY ===")

if __name__ == "__main__":
    test_backend()
