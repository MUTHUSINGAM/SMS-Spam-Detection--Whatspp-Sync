import os
import time
import json
import urllib.request
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.linear_model import LogisticRegression
from sklearn.svm import SVC
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier, VotingClassifier
from sklearn.metrics import accuracy_score, precision_recall_fscore_support, confusion_matrix
import joblib

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
DATASET_URL = "https://raw.githubusercontent.com/justmarkham/DAT5/master/data/SMSSpamCollection.txt"
DATASET_PATH = os.path.join(DATA_DIR, "SMSSpamCollection.txt")

def download_dataset():
    """Downloads the SMS Spam Collection dataset if it doesn't exist."""
    if not os.path.exists(DATA_DIR):
        os.makedirs(DATA_DIR)
        print(f"Created data directory: {DATA_DIR}")
        
    if not os.path.exists(DATASET_PATH):
        print(f"Downloading dataset from {DATASET_URL}...")
        try:
            urllib.request.urlretrieve(DATASET_URL, DATASET_PATH)
            print("Dataset downloaded successfully.")
        except Exception as e:
            print(f"Error downloading dataset: {e}")
            # Try alternative UCI ML source if github fails
            alternative_url = "https://archive.ics.uci.edu/ml/machine-learning-databases/00228/smsspamcollection.zip"
            print(f"Attempting alternative zip download from {alternative_url}...")
            import zipfile
            import io
            try:
                with urllib.request.urlopen(alternative_url) as response:
                    with zipfile.ZipFile(io.BytesIO(response.read())) as zip_ref:
                        zip_ref.extractall(DATA_DIR)
                print("Alternative zip dataset extracted successfully.")
            except Exception as ex:
                raise RuntimeError(f"Failed to obtain dataset from all sources: {ex}")
    else:
        print("Dataset already exists locally.")

def clean_text(text):
    """Basic text cleaning."""
    if not isinstance(text, str):
        return ""
    # Lowercase and strip whitespace
    text = text.lower().strip()
    return text

def train_and_evaluate():
    """Main pipeline to download data, preprocess, train models, evaluate, and save results."""
    download_dataset()
    
    if not os.path.exists(MODELS_DIR):
        os.makedirs(MODELS_DIR)
        print(f"Created models directory: {MODELS_DIR}")
        
    # Load dataset
    df = pd.read_csv(DATASET_PATH, sep="\t", header=None, names=["label", "text"])
    print(f"Dataset loaded. Total records: {len(df)}")
    print(df["label"].value_counts())
    
    # Preprocess text
    df["clean_text"] = df["text"].apply(clean_text)
    
    # Encode labels: ham -> 0, spam -> 1
    df["label_num"] = df["label"].map({"ham": 0, "spam": 1})
    
    X = df["clean_text"]
    y = df["label_num"]
    
    # Train-test split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    print(f"Train set size: {len(X_train)}, Test set size: {len(X_test)}")
    
    # TF-IDF Vectorization
    print("Vectorizing text using TF-IDF...")
    vectorizer = TfidfVectorizer(stop_words="english", min_df=2, max_df=0.9, ngram_range=(1, 2))
    X_train_tfidf = vectorizer.fit_transform(X_train)
    X_test_tfidf = vectorizer.transform(X_test)
    
    # Save vectorizer
    joblib.dump(vectorizer, os.path.join(MODELS_DIR, "vectorizer.joblib"))
    print("Vectorizer saved to models/vectorizer.joblib")
    
    # Define models
    nb = MultinomialNB()
    lr = LogisticRegression(random_state=42, max_iter=1000)
    svm = SVC(kernel="linear", probability=True, random_state=42)
    rf = RandomForestClassifier(n_estimators=100, random_state=42, n_jobs=-1)
    gb = GradientBoostingClassifier(n_estimators=100, random_state=42)
    
    # Soft Voting Ensemble
    voting = VotingClassifier(
        estimators=[
            ("nb", nb),
            ("lr", lr),
            ("svm", svm),
            ("rf", rf),
            ("gb", gb)
        ],
        voting="soft",
        n_jobs=-1
    )
    
    models = {
        "Naive Bayes": nb,
        "Logistic Regression": lr,
        "Support Vector Machine": svm,
        "Random Forest": rf,
        "Gradient Boosting": gb,
        "Ensemble (Voting)": voting
    }
    
    metrics_summary = {}
    
    for name, model in models.items():
        print(f"\nTraining {name}...")
        start_time = time.time()
        model.fit(X_train_tfidf, y_train)
        training_time = time.time() - start_time
        
        # Measure inference latency (per message average over test set)
        start_inf = time.time()
        y_pred = model.predict(X_test_tfidf)
        y_prob = model.predict_proba(X_test_tfidf)[:, 1] if hasattr(model, "predict_proba") else [None] * len(y_pred)
        inference_time_total = time.time() - start_inf
        avg_inference_ms = (inference_time_total / len(X_test)) * 1000
        
        # Calculate Metrics
        acc = accuracy_score(y_test, y_pred)
        precision, recall, f1, _ = precision_recall_fscore_support(y_test, y_pred, average="binary")
        cm = confusion_matrix(y_test, y_pred).tolist() # [[TN, FP], [FN, TP]]
        
        metrics_summary[name] = {
            "accuracy": float(acc),
            "precision": float(precision),
            "recall": float(recall),
            "f1_score": float(f1),
            "training_time_sec": float(training_time),
            "avg_inference_ms": float(avg_inference_ms),
            "confusion_matrix": cm
        }
        
        print(f"{name} Results:")
        print(f"  Accuracy:  {acc:.4f}")
        print(f"  Precision: {precision:.4f}")
        print(f"  Recall:    {recall:.4f}")
        print(f"  F1 Score:  {f1:.4f}")
        print(f"  Training Time: {training_time:.2f}s")
        print(f"  Avg Inference Time: {avg_inference_ms:.4f}ms")
        
        # Save trained model
        model_filename = name.lower().replace(" ", "_").replace("(", "").replace(")", "") + ".joblib"
        joblib.dump(model, os.path.join(MODELS_DIR, model_filename))
        print(f"Saved {name} to models/{model_filename}")
        
    # Save metrics JSON
    with open(os.path.join(MODELS_DIR, "metrics.json"), "w") as f:
        json.dump(metrics_summary, f, indent=4)
    print("\nMetrics summary saved to models/metrics.json")

if __name__ == "__main__":
    train_and_evaluate()
