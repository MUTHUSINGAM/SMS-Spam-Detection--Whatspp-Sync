import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  ShieldAlert, 
  ShieldCheck, 
  Layers, 
  MessageSquare, 
  Smartphone, 
  BarChart2, 
  Radio, 
  Server, 
  Clock, 
  RefreshCw, 
  Send, 
  CheckCircle,
  Database,
  ArrowRight,
  Info
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer 
} from 'recharts';

// Backend API URL configuration
const API_URL = 'http://localhost:8000';
const WS_URL = 'ws://localhost:8000/ws';

// Quick template messages for easy testing
const SAMPLE_TEMPLATES = [
  { text: "Hey! Are you still down for lunch today at 1pm?", label: "ham", description: "Casual lunch invitation" },
  { text: "URGENT! Your mobile number has won a £2,000 prize! Claim now by calling 09066364589. Claim code: 8821.", label: "spam", description: "Prize scam" },
  { text: "Can you send me the slides for the meeting tomorrow? Thanks.", label: "ham", description: "Work message" },
  { text: "FREE entry into our £250 weekly competition! Text entry to 88066 to win. T&Cs apply.", label: "spam", description: "Subscription scam" },
  { text: "Sorry, I'll be late. Traffic is really bad. Start without me.", label: "ham", description: "Late notification" },
  { text: "Congratulations! You've been selected for a personal loan up to $50,000. No credit check required. Click http://loan-quick.com/now", label: "spam", description: "Loan phishing" }
];

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [apiStatus, setApiStatus] = useState('offline');
  const [modelsMetrics, setModelsMetrics] = useState({});
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  
  // Single predictor state
  const [predictText, setPredictText] = useState('');
  const [predictModel, setPredictModel] = useState('all');
  const [predictResults, setPredictResults] = useState(null);
  const [predicting, setPredicting] = useState(false);
  
  // Real-time Mobile simulator state
  const [wsConnected, setWsConnected] = useState(false);
  const [mobileSender, setMobileSender] = useState('+1 (555) 019-2834');
  const [mobileMessage, setMobileMessage] = useState('');
  const [isSendingSim, setIsSendingSim] = useState(false);
  const [smsLogs, setSmsLogs] = useState([]);
  const [phoneMessages, setPhoneMessages] = useState([
    { id: '1', sender: 'System', text: 'Welcome to the SMS Filter Hub! Use the trigger panel on the left to simulate incoming SMS messages from your actual phone or virtual endpoints.', isIncoming: true, isSpam: false, timestamp: new Date().toLocaleTimeString() }
  ]);
  const [selectedConfusionModel, setSelectedConfusionModel] = useState('Ensemble (Voting)');
  const [spamAlertActive, setSpamAlertActive] = useState(false);

  const wsRef = useRef(null);
  const chatEndRef = useRef(null);

  // Auto scroll chat to bottom when new SMS arrives
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [phoneMessages]);

  // Load metrics & status
  const checkStatusAndMetrics = async () => {
    try {
      const statusRes = await fetch(`${API_URL}/api/status`);
      const statusData = await statusRes.json();
      
      if (statusData.status === 'ready') {
        setApiStatus('online');
      } else {
        setApiStatus('training_required');
      }
      
      const metricsRes = await fetch(`${API_URL}/api/models`);
      if (metricsRes.ok) {
        const metricsData = await metricsRes.json();
        setModelsMetrics(metricsData);
      }
    } catch (error) {
      console.error("Error communicating with backend:", error);
      setApiStatus('offline');
    } finally {
      setLoadingMetrics(false);
    }
  };

  useEffect(() => {
    checkStatusAndMetrics();
    // Poll status every 10 seconds
    const interval = setInterval(checkStatusAndMetrics, 10000);
    return () => clearInterval(interval);
  }, []);

  // Manage WebSockets
  useEffect(() => {
    const connectWebSocket = () => {
      console.log("Connecting to WebSocket...");
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log("WebSocket connected.");
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          // Standard structure from backend: { id, sender, text, predictions, timestamp }
          const timestamp = new Date(payload.timestamp).toLocaleTimeString();
          
          // Use the Ensemble Voting model to decide main class
          const ensembleResult = payload.predictions?.["Ensemble (Voting)"] || { label: "ham" };
          const isSpam = ensembleResult.label === 'spam';

          // Update phone UI messages
          setPhoneMessages(prev => {
            if (prev.some(m => m.id === payload.id)) return prev;
            return [
              ...prev,
              { 
                id: payload.id, 
                sender: payload.sender, 
                text: payload.text, 
                isIncoming: true, 
                isSpam, 
                timestamp 
              }
            ];
          });

          // Trigger screen shake & glow if spam
          if (isSpam) {
            setSpamAlertActive(true);
            setTimeout(() => setSpamAlertActive(false), 2000);
          }

          // Add to log list
          setSmsLogs(prev => {
            if (prev.some(l => l.id === payload.id)) return prev;
            return [
              {
                id: payload.id,
                sender: payload.sender,
                text: payload.text,
                predictions: payload.predictions,
                timestamp,
                isSpam
              },
              ...prev
            ];
          });
        } catch (e) {
          console.error("Error parsing websocket message:", e);
        }
      };

      ws.onclose = () => {
        console.log("WebSocket disconnected. Reconnecting in 3 seconds...");
        setWsConnected(false);
        setTimeout(connectWebSocket, 3000);
      };

      ws.onerror = (err) => {
        console.error("WebSocket error:", err);
        ws.close();
      };
    };

    connectWebSocket();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Handle single text predict form
  const handleSinglePredict = async (e) => {
    e.preventDefault();
    if (!predictText.trim()) return;

    setPredicting(true);
    setPredictResults(null);
    
    try {
      const res = await fetch(`${API_URL}/api/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: predictText,
          model_name: predictModel
        })
      });

      if (!res.ok) {
        throw new Error(`API error: ${res.statusText}`);
      }

      const data = await res.json();
      setPredictResults(data);
    } catch (error) {
      console.error("Error predicting:", error);
      alert("Failed to get prediction from backend. Ensure main.py server is running.");
    } finally {
      setPredicting(false);
    }
  };

  // Handle mock message simulation trigger
  const handleSimulateSubmit = async (e) => {
    e.preventDefault();
    if (!mobileMessage.trim()) return;

    setIsSendingSim(true);
    try {
      const res = await fetch(`${API_URL}/api/simulate-sms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: mobileSender,
          text: mobileMessage
        })
      });
      
      if (res.ok) {
        setMobileMessage('');
      } else {
        alert("Failed to trigger simulation.");
      }
    } catch (error) {
      console.error("Simulation error:", error);
    } finally {
      setIsSendingSim(false);
    }
  };

  const loadTemplateIntoPredict = (text) => {
    setPredictText(text);
  };

  const loadTemplateIntoSim = (text) => {
    setMobileMessage(text);
  };

  // Convert metrics data to chart array
  const getMetricsChartData = () => {
    return Object.entries(modelsMetrics).map(([name, metrics]) => ({
      name,
      Accuracy: parseFloat((metrics.accuracy * 100).toFixed(2)),
      Precision: parseFloat((metrics.precision * 100).toFixed(2)),
      F1Score: parseFloat((metrics.f1_score * 100).toFixed(2))
    }));
  };

  const getLatencyChartData = () => {
    return Object.entries(modelsMetrics)
      .map(([name, metrics]) => ({
        name,
        Latency: parseFloat(metrics.avg_inference_ms.toFixed(4))
      }))
      .sort((a, b) => a.Latency - b.Latency);
  };

  // Calculate totals for dashboard KPIs
  const totalSMSLogged = smsLogs.length;
  const spamBlockedCount = smsLogs.filter(log => log.isSpam).length;
  const hamReceivedCount = totalSMSLogged - spamBlockedCount;
  const detectionAccuracy = modelsMetrics["Ensemble (Voting)"] 
    ? (modelsMetrics["Ensemble (Voting)"].accuracy * 100).toFixed(1) + "%"
    : "98.0%";

  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div>
          <div className="logo-container">
            <Shield className="logo-icon" size={28} />
            <span className="logo-text">SMS SENTINEL</span>
          </div>
          
          <nav className="nav-links">
            <div 
              className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
              onClick={() => setActiveTab('dashboard')}
            >
              <BarChart2 size={18} />
              Dashboard Overview
            </div>
            
            <div 
              className={`nav-item ${activeTab === 'comparison' ? 'active' : ''}`}
              onClick={() => setActiveTab('comparison')}
            >
              <Layers size={18} />
              Model Comparison
            </div>
            
            <div 
              className={`nav-item ${activeTab === 'predictor' ? 'active' : ''}`}
              onClick={() => setActiveTab('predictor')}
            >
              <MessageSquare size={18} />
              Single Tester
            </div>
            
            <div 
              className={`nav-item ${activeTab === 'mobile' ? 'active' : ''}`}
              onClick={() => setActiveTab('mobile')}
            >
              <Smartphone size={18} />
              Mobile Hub
            </div>
          </nav>
        </div>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {/* API Status Badge */}
          <div className={`status-badge ${apiStatus === 'offline' ? 'offline' : ''}`}>
            <span className="status-dot online"></span>
            <span>API: {apiStatus.toUpperCase().replace('_', ' ')}</span>
          </div>
          
          {/* WebSocket Status Badge */}
          <div className={`status-badge ${!wsConnected ? 'offline' : ''}`}>
            <span className={`status-dot ${wsConnected ? 'online' : ''}`}></span>
            <span>STREAM: {wsConnected ? 'CONNECTED' : 'DISCONNECTED'}</span>
          </div>
        </div>
      </aside>

      {/* Main Dashboard Content */}
      <main className="main-content">
        
        {/* Header */}
        <header className="header">
          <div className="header-title">
            {activeTab === 'dashboard' && (
              <>
                <h1>Spam Detection Dashboard</h1>
                <p>Real-time machine learning monitoring & mobile spam filtering engine.</p>
              </>
            )}
            {activeTab === 'comparison' && (
              <>
                <h1>ML Models Comparison</h1>
                <p>Detailed performance benchmarks, training times, and confusion matrices.</p>
              </>
            )}
            {activeTab === 'predictor' && (
              <>
                <h1>Interactive Testing Arena</h1>
                <p>Submit custom texts and inspect detailed classifications from multiple models.</p>
              </>
            )}
            {activeTab === 'mobile' && (
              <>
                <h1>Mobile Connection & Webhook Hub</h1>
                <p>Configure Twilio incoming SMS gateways or simulate live stream detection feeds.</p>
              </>
            )}
          </div>
          
          <button 
            className="btn-primary" 
            style={{ padding: '0.6rem 1rem', fontSize: '0.85rem' }}
            onClick={checkStatusAndMetrics}
          >
            <RefreshCw size={14} />
            Sync System
          </button>
        </header>

        {/* ==================== DASHBOARD TAB ==================== */}
        {activeTab === 'dashboard' && (
          <div>
            {/* KPI Cards Grid */}
            <div className="stats-grid">
              <div className="stat-card glass-panel">
                <div className="stat-info">
                  <h3>Spam Detection Accuracy</h3>
                  <div className="stat-value">{detectionAccuracy}</div>
                  <div className="stat-sub">Ensemble soft voting model</div>
                </div>
                <div className="stat-icon-wrapper cyan">
                  <ShieldCheck size={24} />
                </div>
              </div>

              <div className="stat-card glass-panel">
                <div className="stat-info">
                  <h3>Total Messages Logged</h3>
                  <div className="stat-value">{totalSMSLogged}</div>
                  <div className="stat-sub">Across all connected sessions</div>
                </div>
                <div className="stat-icon-wrapper purple">
                  <Database size={24} />
                </div>
              </div>

              <div className="stat-card glass-panel">
                <div className="stat-info">
                  <h3>Spam Blocked</h3>
                  <div className="stat-value text-spam" style={{ color: 'var(--color-spam)' }}>{spamBlockedCount}</div>
                  <div className="stat-sub">Filtered and muted</div>
                </div>
                <div className="stat-icon-wrapper red">
                  <ShieldAlert size={24} />
                </div>
              </div>

              <div className="stat-card glass-panel">
                <div className="stat-info">
                  <h3>Legitimate Messages (Ham)</h3>
                  <div className="stat-value" style={{ color: 'var(--color-ham)' }}>{hamReceivedCount}</div>
                  <div className="stat-sub">Delivered successfully</div>
                </div>
                <div className="stat-icon-wrapper green">
                  <CheckCircle size={24} />
                </div>
              </div>
            </div>

            {/* Dashboard Graphs Section */}
            <div className="dashboard-layout">
              {/* Models Comparison Chart */}
              <div className="glass-panel panel-body" style={{ minHeight: '350px' }}>
                <h2 className="panel-title">
                  <BarChart2 size={20} className="logo-icon" />
                  Model Metric Overview (%)
                </h2>
                {loadingMetrics ? (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '250px' }}>
                    <RefreshCw size={24} className="logo-icon animate-spin" />
                  </div>
                ) : Object.keys(modelsMetrics).length > 0 ? (
                  <div style={{ width: '100%', height: '280px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={getMetricsChartData()}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} tickLine={false} />
                        <YAxis domain={[70, 100]} stroke="#94a3b8" fontSize={10} tickLine={false} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#111224', borderColor: 'rgba(255,255,255,0.1)' }}
                          labelStyle={{ color: '#fff', fontWeight: 600 }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px', color: '#94a3b8' }} />
                        <Bar dataKey="Accuracy" fill="#00f2fe" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Precision" fill="#9b51e0" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="F1Score" fill="#ff007f" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="text-center" style={{ padding: '4rem 1rem', color: 'var(--color-text-secondary)' }}>
                    No trained metrics found. Please verify the backend trained files.
                  </div>
                )}
              </div>

              {/* Inference Latency Speed Benchmark */}
              <div className="glass-panel panel-body" style={{ minHeight: '350px' }}>
                <h2 className="panel-title">
                  <Clock size={20} className="logo-icon" />
                  Inference Latency (ms)
                </h2>
                {loadingMetrics ? (
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '250px' }}>
                    <RefreshCw size={24} className="logo-icon animate-spin" />
                  </div>
                ) : Object.keys(modelsMetrics).length > 0 ? (
                  <div style={{ width: '100%', height: '280px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        layout="vertical"
                        data={getLatencyChartData()}
                        margin={{ top: 10, right: 10, left: 15, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                        <XAxis type="number" stroke="#94a3b8" fontSize={10} />
                        <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={9} tickLine={false} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#111224', borderColor: 'rgba(255,255,255,0.1)' }}
                        />
                        <Bar dataKey="Latency" fill="#00e676" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="text-center" style={{ padding: '4rem 1rem', color: 'var(--color-text-secondary)' }}>
                    No trained metrics found.
                  </div>
                )}
              </div>
            </div>

            {/* Live Logs Overview */}
            <div className="glass-panel panel-body">
              <h2 className="panel-title">
                <Radio size={20} className="logo-icon" />
                Live SMS Traffic Stream Logs
              </h2>
              {smsLogs.length === 0 ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                  <Smartphone size={32} style={{ marginBottom: '1rem', opacity: 0.3 }} />
                  <p>Awaiting incoming real-time SMS connection traffic...</p>
                  <p style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>Send SMS messages to your Twilio number or use the Mobile Hub to simulate a stream.</p>
                </div>
              ) : (
                <div className="logs-list">
                  {smsLogs.map(log => (
                    <div key={log.id} className={`log-item ${log.isSpam ? 'spam' : 'ham'}`}>
                      <div className="log-meta">
                        <span className="log-phone">{log.sender}</span>
                        <span className="log-time">{log.timestamp}</span>
                      </div>
                      <p className="log-text">"{log.text}"</p>
                      <div className="log-badges">
                        {Object.entries(log.predictions).map(([name, pred]) => (
                          <span 
                            key={name} 
                            className={`log-badge-item ${pred.label === 'spam' ? 'spam' : 'ham'}`}
                          >
                            {name}: {pred.label.toUpperCase()} ({(pred.confidence * 100).toFixed(0)}%)
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== MODEL COMPARISON TAB ==================== */}
        {activeTab === 'comparison' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            
            {/* Benchmark Table Card */}
            <div className="glass-panel panel-body">
              <h2 className="panel-title">
                <Database size={20} className="logo-icon" />
                ML Classifier Metrics Breakdown
              </h2>
              <div className="comparison-table-wrapper">
                <table className="comparison-table">
                  <thead>
                    <tr>
                      <th>Model Name</th>
                      <th>Accuracy</th>
                      <th>Precision</th>
                      <th>Recall</th>
                      <th>F1-Score</th>
                      <th>Training Duration</th>
                      <th>Avg Inference Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.keys(modelsMetrics).length > 0 ? (
                      Object.entries(modelsMetrics).map(([name, metrics], index) => (
                        <tr key={name}>
                          <td>
                            <div className="model-badge">
                              <span 
                                className="model-indicator" 
                                style={{ 
                                  backgroundColor: 
                                    name === 'Ensemble (Voting)' ? 'var(--accent-cyan)' :
                                    name === 'Support Vector Machine' ? 'var(--accent-purple)' :
                                    name === 'Random Forest' ? 'var(--accent-pink)' : '#64748b'
                                }}
                              ></span>
                              {name}
                            </div>
                          </td>
                          <td>{(metrics.accuracy * 100).toFixed(2)}%</td>
                          <td>{(metrics.precision * 100).toFixed(2)}%</td>
                          <td>{(metrics.recall * 100).toFixed(2)}%</td>
                          <td>{(metrics.f1_score * 100).toFixed(2)}%</td>
                          <td>{metrics.training_time_sec.toFixed(3)} s</td>
                          <td>{metrics.avg_inference_ms.toFixed(4)} ms</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="7" style={{ textAlign: 'center', padding: '3rem' }}>
                          Awaiting metric logs from backend...
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Confusion Matrix Section */}
            <div className="dashboard-layout">
              {/* Matrix Card */}
              <div className="glass-panel panel-body">
                <h2 className="panel-title">
                  <ShieldCheck size={20} className="logo-icon" />
                  Confusion Matrix Visualizer
                </h2>
                
                <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <label style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>Select Model:</label>
                  <select 
                    value={selectedConfusionModel} 
                    onChange={(e) => setSelectedConfusionModel(e.target.value)}
                    className="select-input"
                    style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
                  >
                    {Object.keys(modelsMetrics).map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>

                {modelsMetrics[selectedConfusionModel] ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.5rem' }}>
                    
                    {/* Confusion Grid Layout */}
                    <div style={{ 
                      display: 'grid', 
                      gridTemplateColumns: '80px 140px 140px', 
                      gap: '0.5rem', 
                      textAlign: 'center',
                      fontFamily: 'var(--font-display)',
                      fontSize: '0.9rem'
                    }}>
                      {/* Empty top corner */}
                      <div></div>
                      <div style={{ fontWeight: 600, color: 'var(--color-ham)', padding: '0.5rem' }}>Predicted HAM</div>
                      <div style={{ fontWeight: 600, color: 'var(--color-spam)', padding: '0.5rem' }}>Predicted SPAM</div>
                      
                      {/* Row 1 */}
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        fontWeight: 600, 
                        color: 'var(--color-ham)' 
                      }}>Actual HAM</div>
                      
                      {/* TN */}
                      <div style={{ 
                        background: 'rgba(52, 199, 89, 0.1)', 
                        border: '1px solid rgba(52, 199, 89, 0.3)',
                        borderRadius: '8px', 
                        padding: '1.5rem',
                      }}>
                        <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-ham)' }}>
                          {modelsMetrics[selectedConfusionModel].confusion_matrix[0][0]}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>True Negative (TN)</div>
                      </div>
                      
                      {/* FP */}
                      <div style={{ 
                        background: 'rgba(255, 59, 48, 0.05)', 
                        border: '1px dashed rgba(255, 59, 48, 0.2)',
                        borderRadius: '8px', 
                        padding: '1.5rem',
                      }}>
                        <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-text-muted)' }}>
                          {modelsMetrics[selectedConfusionModel].confusion_matrix[0][1]}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>False Positive (FP)</div>
                      </div>

                      {/* Row 2 */}
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        fontWeight: 600, 
                        color: 'var(--color-spam)' 
                      }}>Actual SPAM</div>
                      
                      {/* FN */}
                      <div style={{ 
                        background: 'rgba(255, 59, 48, 0.05)', 
                        border: '1px dashed rgba(255, 59, 48, 0.2)',
                        borderRadius: '8px', 
                        padding: '1.5rem',
                      }}>
                        <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-text-muted)' }}>
                          {modelsMetrics[selectedConfusionModel].confusion_matrix[1][0]}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>False Negative (FN)</div>
                      </div>
                      
                      {/* TP */}
                      <div style={{ 
                        background: 'rgba(255, 59, 48, 0.15)', 
                        border: '1px solid rgba(255, 59, 48, 0.4)',
                        borderRadius: '8px', 
                        padding: '1.5rem',
                        boxShadow: 'var(--shadow-glow-spam)'
                      }}>
                        <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--color-spam)' }}>
                          {modelsMetrics[selectedConfusionModel].confusion_matrix[1][1]}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>True Positive (TP)</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: '3rem', textAlign: 'center' }}>Loading confusion matrix...</div>
                )}
              </div>

              {/* Ensemble Explanation Card */}
              <div className="glass-panel panel-body" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <h2 className="panel-title">
                    <Info size={20} className="logo-icon" />
                    How Ensemble Soft Voting Works
                  </h2>
                  <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)', marginBottom: '1rem', lineHeight: 1.6 }}>
                    Rather than relying on a single classifier, our **Ensemble (Voting) Classifier** aggregates predictions across 5 diverse underlying models:
                  </p>
                  <ul style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', marginLeft: '1.25rem', display: 'flex', flex: 1, flexDirection: 'column', gap: '0.5rem', lineHeight: 1.5 }}>
                    <li><strong>Naive Bayes:</strong> Evaluates word likelihoods. Extremely fast.</li>
                    <li><strong>Logistic Regression:</strong> Estimates linear boundaries in the high-dimensional TF-IDF space.</li>
                    <li><strong>SVM:</strong> Maximizes margins between classes. Highest standalone F1.</li>
                    <li><strong>Random Forest:</strong> Bagging decision-tree model providing structural variety.</li>
                    <li><strong>Gradient Boosting:</strong> Boosting trees sequentially to correct prior errors.</li>
                  </ul>
                  <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)', marginTop: '1.25rem', lineHeight: 1.6 }}>
                    The soft voting classifier sums the individual predicted probability vectors of all models and chooses the class with the highest average probability. This reduces individual model variance and delivers robust filtering.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SINGLE TESTER TAB ==================== */}
        {activeTab === 'predictor' && (
          <div className="dashboard-layout" style={{ gridTemplateColumns: '1fr 1fr' }}>
            {/* Input Playground Form */}
            <div className="glass-panel panel-body">
              <h2 className="panel-title">
                <Radio size={20} className="logo-icon" />
                Text Tester Playground
              </h2>
              
              <form onSubmit={handleSinglePredict} className="predict-form">
                <div className="form-group">
                  <label>Select ML Model Model</label>
                  <select 
                    value={predictModel} 
                    onChange={(e) => setPredictModel(e.target.value)}
                    className="select-input"
                  >
                    <option value="all">All Models (Evaluate Parallel)</option>
                    {Object.keys(modelsMetrics).map(name => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Input Message Text (SMS or Email Body)</label>
                  <textarea
                    className="text-area"
                    value={predictText}
                    onChange={(e) => setPredictText(e.target.value)}
                    placeholder="Type or paste message here to test..."
                  ></textarea>
                </div>

                <button 
                  type="submit" 
                  className="btn-primary" 
                  disabled={predicting || !predictText.trim()}
                >
                  {predicting ? (
                    <>
                      <RefreshCw className="animate-spin" size={18} />
                      Classifying...
                    </>
                  ) : (
                    <>
                      Run Verification
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </form>

              {/* Quick Click Templates */}
              <div style={{ marginTop: '2rem' }}>
                <h3 style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)', marginBottom: '0.75rem', fontWeight: 600 }}>
                  Quick Templates (Click to load):
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {SAMPLE_TEMPLATES.map((tmpl, idx) => (
                    <button 
                      key={idx}
                      onClick={() => loadTemplateIntoPredict(tmpl.text)}
                      style={{ 
                        textAlign: 'left', 
                        padding: '0.6rem 0.85rem', 
                        fontSize: '0.8rem', 
                        borderRadius: '8px',
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid var(--card-border)',
                        color: 'var(--color-text-secondary)',
                        cursor: 'pointer',
                        transition: 'var(--transition-smooth)'
                      }}
                      onMouseEnter={(e) => e.target.style.background = 'rgba(255,255,255,0.05)'}
                      onMouseLeave={(e) => e.target.style.background = 'rgba(255,255,255,0.02)'}
                    >
                      <strong style={{ color: tmpl.label === 'spam' ? 'var(--color-spam)' : 'var(--color-ham)' }}>
                        [{tmpl.label.toUpperCase()}]
                      </strong>{' '}
                      {tmpl.description}: "{tmpl.text.substring(0, 50)}..."
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Classification Analysis Output */}
            <div className="glass-panel panel-body" style={{ minHeight: '400px' }}>
              <h2 className="panel-title">
                <ShieldCheck size={20} className="logo-icon" />
                Inference Result Analysis
              </h2>

              {!predictResults && !predicting && (
                <div style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  height: '300px', 
                  color: 'var(--color-text-muted)' 
                }}>
                  <Shield size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
                  <p>Provide message text and run verification to inspect output.</p>
                </div>
              )}

              {predicting && (
                <div style={{ 
                  display: 'flex', 
                  flexDirection: 'column', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  height: '300px' 
                }}>
                  <RefreshCw className="animate-spin logo-icon" size={32} style={{ marginBottom: '1rem' }} />
                  <p style={{ color: 'var(--color-text-secondary)' }}>Processing content vector representations...</p>
                </div>
              )}

              {predictResults && (
                <div className="prediction-results">
                  {/* Single Model Result layout */}
                  {predictResults.model && (
                    <div className={`pred-result-card ${predictResults.prediction.label}`}>
                      <div className="result-header">
                        <span className="result-badge">{predictResults.prediction.label}</span>
                        <span className="result-confidence">
                          Confidence: {(predictResults.prediction.confidence * 100).toFixed(1)}%
                        </span>
                      </div>
                      <p style={{ fontSize: '0.9rem', lineHeight: 1.4 }}>
                        Selected model <strong>{predictResults.model}</strong> classifies this text as:
                      </p>
                      <div style={{ 
                        marginTop: '1rem', 
                        height: '8px', 
                        background: 'rgba(0,0,0,0.2)', 
                        borderRadius: '4px',
                        overflow: 'hidden'
                      }}>
                        <div style={{ 
                          width: `${predictResults.prediction.confidence * 100}%`,
                          height: '100%',
                          background: predictResults.prediction.label === 'spam' ? 'var(--color-spam)' : 'var(--color-ham)'
                        }} />
                      </div>
                    </div>
                  )}

                  {/* Multi Model results grid */}
                  {predictResults.results && (
                    <div>
                      <p style={{ fontSize: '0.9rem', color: 'var(--color-text-secondary)' }}>
                        Comparative verification results across all 6 models:
                      </p>
                      
                      <div className="results-grid-multi">
                        {Object.entries(predictResults.results).map(([name, res]) => {
                          const isSpam = res.label === 'spam';
                          return (
                            <div key={name} className={`mini-pred-card ${isSpam ? 'spam' : 'ham'}`}>
                              <div className="mini-model-name">{name}</div>
                              <div className={`mini-label ${isSpam ? 'spam' : 'ham'}`}>
                                {res.label ? res.label.toUpperCase() : 'ERROR'}
                              </div>
                              <div className="mini-prob">
                                {res.confidence ? `Conf: ${(res.confidence * 100).toFixed(0)}%` : res.error}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div style={{ 
                    marginTop: '2rem', 
                    padding: '1rem', 
                    borderRadius: '10px', 
                    background: 'rgba(255,255,255,0.01)',
                    border: '1px solid var(--card-border)',
                    fontSize: '0.85rem',
                    color: 'var(--color-text-secondary)'
                  }}>
                    <h4 style={{ fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: '0.25rem' }}>
                      Cleaned Input Payload:
                    </h4>
                    <p style={{ fontStyle: 'italic' }}>"{predictResults.text}"</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== MOBILE HUB TAB ==================== */}
        {activeTab === 'mobile' && (
          <div className="dashboard-layout" style={{ gridTemplateColumns: '1fr 320px' }}>
            
            {/* Twilio and WebSocket Simulation Panel */}
            <div className="glass-panel panel-body">
              <h2 className="panel-title">
                <Radio size={20} className="logo-icon" />
                Connection Configurations (Option 3)
              </h2>

              <div className="tabs-container">
                <button className="tab-btn active">Real-Time Mobile SMS Webhook</button>
              </div>

              <div className="twilio-panel">
                <div className="twilio-instruction-box">
                  <h3 style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--accent-cyan)' }}>
                    <Server size={16} />
                    Webhook API Details
                  </h3>
                  <p style={{ marginTop: '0.5rem', lineHeight: 1.4 }}>
                    To redirect actual SMS traffic from your mobile number into this system:
                  </p>
                  <ol>
                    <li>Expose your local backend port <strong>8000</strong> using an HTTP tunnel (e.g. run <code style={{color:'#fff'}}>ngrok http 8000</code>).</li>
                    <li>Copy your public ngrok HTTPS URL.</li>
                    <li>Log into your <strong>Twilio Console</strong>, navigate to phone numbers, and paste the URL under **"A MESSAGE COMES IN"** webhook settings:</li>
                  </ol>
                  <div className="code-snippet">
                    [YOUR_NGROK_URL]/api/webhook/twilio
                  </div>
                </div>

                {/* Simulation Panel to bypass Twilio account restrictions */}
                <div style={{ marginTop: '1rem', borderTop: '1px solid var(--card-border)', paddingTop: '1.5rem' }}>
                  <h3 className="panel-title" style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>
                    <Smartphone size={16} className="logo-icon" />
                    Quick Mobile SMS Stream Simulator
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '1.25rem' }}>
                    Don't have a Twilio paid API account ready? Use this form to simulate an incoming message payload sent to the backend. The backend will evaluate it across all models and broadcast the result to the dashboard instantly.
                  </p>

                  <form onSubmit={handleSimulateSubmit} className="predict-form">
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1rem' }}>
                      <div className="form-group">
                        <label>Simulated Sender</label>
                        <input 
                          type="text" 
                          className="select-input" 
                          value={mobileSender}
                          onChange={(e) => setMobileSender(e.target.value)}
                          placeholder="+1 (555) 000-0000"
                        />
                      </div>
                      <div className="form-group">
                        <label>Select Template</label>
                        <select 
                          className="select-input"
                          onChange={(e) => loadTemplateIntoSim(e.target.value)}
                          defaultValue=""
                        >
                          <option value="" disabled>-- Click standard template message --</option>
                          {SAMPLE_TEMPLATES.map((tmpl, idx) => (
                            <option key={idx} value={tmpl.text}>
                              [{tmpl.label.toUpperCase()}] {tmpl.description}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-group">
                      <label>Message Content</label>
                      <input 
                        type="text"
                        className="select-input"
                        value={mobileMessage}
                        onChange={(e) => setMobileMessage(e.target.value)}
                        placeholder="Write simulated SMS payload..."
                        required
                      />
                    </div>

                    <button 
                      type="submit" 
                      className="btn-primary" 
                      disabled={isSendingSim || !mobileMessage.trim()}
                    >
                      {isSendingSim ? (
                        <RefreshCw className="animate-spin" size={16} />
                      ) : (
                        <>
                          <Send size={16} />
                          Send Mock SMS
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* Smartphone UI Mockup */}
            <div className="phone-mockup-wrapper">
              <div className={`phone-case ${spamAlertActive ? 'active-spam' : ''}`}>
                <div className="phone-notch">
                  <div className="phone-speaker"></div>
                </div>
                
                <div className="phone-screen">
                  {/* Phone Screen Header */}
                  <div className="phone-header">
                    <div className="phone-sender-info">
                      <div className="phone-avatar">SMS</div>
                      <div>
                        <div className="phone-number-title">Live SMS Filter</div>
                        <div style={{ fontSize: '0.6rem', color: wsConnected ? 'var(--color-ham)' : 'var(--color-spam)' }}>
                          {wsConnected ? '● Online Gateway' : '● Offline'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Phone Screen Chat Area */}
                  <div className="phone-chat-list">
                    {phoneMessages.map(msg => (
                      <div 
                        key={msg.id} 
                        className={`sms-bubble ${msg.isIncoming ? 'incoming' : 'outgoing'} ${msg.isSpam ? 'spam-flag' : ''}`}
                      >
                        {msg.isIncoming && msg.sender !== 'System' && (
                          <div style={{ fontWeight: 700, fontSize: '0.65rem', marginBottom: '0.15rem', color: 'var(--accent-cyan)' }}>
                            {msg.sender}
                          </div>
                        )}
                        <div style={{ wordBreak: 'break-word' }}>{msg.text}</div>
                        <div className="sms-time">{msg.timestamp}</div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Phone Screen Input Area */}
                  <div className="phone-input-bar">
                    <input 
                      type="text" 
                      className="phone-input" 
                      placeholder="Read only inbox..." 
                      disabled 
                    />
                    <button className="phone-send-btn" disabled>
                      <Send size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
            
          </div>
        )}

      </main>
    </div>
  );
}

export default App;
