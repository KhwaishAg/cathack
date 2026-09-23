import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const api = axios.create({ baseURL: BASE_URL });

// ---------- Operators / Dashboard ----------
export const getOperators = () => api.get("/api/operators").then((r) => r.data);
export const getOperator = (id) => api.get(`/api/operators/${id}`).then((r) => r.data);
export const getDashboard = (id) => api.get(`/api/operators/${id}/dashboard`).then((r) => r.data);
export const getTask = (id) => api.get(`/api/tasks/${id}`).then((r) => r.data);
export const getLatestTelemetry = (taskId) =>
  api.get(`/api/tasks/${taskId}/telemetry/latest`).then((r) => r.data);
export const startTask = (id) => api.post(`/api/tasks/${id}/start`).then((r) => r.data);
export const completeTask = (id, actualTimeMin) =>
  api.post(`/api/tasks/${id}/complete`, null, { params: actualTimeMin != null ? { actual_time_min: actualTimeMin } : {} }).then((r) => r.data);
export const startNewTask = (operatorId, taskType, weather) =>
  api.post("/api/tasks/start-new", null, { params: { operator_id: operatorId, task_type: taskType, weather } }).then((r) => r.data);

// ---------- Safety ----------
export const getSafetyStatus = () => api.get("/api/safety/status").then((r) => r.data);
export const getIncidents = (operatorId) =>
  api.get("/api/safety/incidents", { params: operatorId ? { operator_id: operatorId } : {} }).then((r) => r.data);
export const acknowledgeSafety = () => api.post("/api/safety/acknowledge").then((r) => r.data);

// ---------- Prediction ----------
export const predictEta = (payload) => api.post("/api/predict/eta", payload).then((r) => r.data);
export const predictWhatIf = (payload) => api.post("/api/predict/what-if", payload).then((r) => r.data);

// ---------- Anomaly ----------
export const checkAnomaly = (payload) => api.post("/api/anomaly/check", payload).then((r) => r.data);
export const submitAnomalyFeedback = (payload) => api.post("/api/anomaly/feedback", payload).then((r) => r.data);

// ---------- Training ----------
export const getRecommendedTraining = (operatorId) =>
  api.get(`/api/training/recommended/${operatorId}`).then((r) => r.data);
export const completeTraining = (trainingId, operatorId) =>
  api.post(`/api/training/${trainingId}/complete`, null, { params: { operator_id: operatorId } }).then((r) => r.data);

// ---------- Operator notes (issue reports + handover notes) ----------
export const createNote = (payload) => api.post("/api/notes", null, { params: payload }).then((r) => r.data);
export const getNotes = (operatorId, noteType) =>
  api.get(`/api/notes/${operatorId}`, { params: noteType ? { note_type: noteType } : {} }).then((r) => r.data);

// ---------- Operator Digital Twin ----------
export const getDigitalTwin = (operatorId) =>
  api.get(`/api/digital-twin/${operatorId}`).then((r) => r.data);

// ---------- Site Hazard Map ----------
export const getHazardMap = () => api.get("/api/site/hazard-map").then((r) => r.data);

// ---------- Shadow Expert ----------
export const getShadowExpert = (operatorId) =>
  api.get(`/api/shadow-expert/${operatorId}`).then((r) => r.data);

// ---------- Alert Budget / Handover ----------
export const getGroupedAlerts = (operatorId) =>
  api.get(`/api/alerts/grouped/${operatorId}`).then((r) => r.data);
export const getHandover = (operatorId) =>
  api.get(`/api/handover/${operatorId}`).then((r) => r.data);

// ---------- Demo / Live Control Remote ----------
export const triggerSafetyHazard = (operatorId) =>
  api.post("/api/demo/trigger-safety-hazard", null, { params: operatorId ? { operator_id: operatorId } : {} }).then((r) => r.data);
export const clearSafetyHazard = () => api.post("/api/demo/clear-safety-hazard").then((r) => r.data);
export const triggerSeatbeltUnfastened = (operatorId) =>
  api.post("/api/demo/trigger-seatbelt-unfastened", null, { params: operatorId ? { operator_id: operatorId } : {} }).then((r) => r.data);
export const clearSeatbeltUnfastened = () => api.post("/api/demo/clear-seatbelt-unfastened").then((r) => r.data);
export const spikeIdleTime = (operatorId) =>
  api.post("/api/demo/spike-idle-time", null, { params: { operator_id: operatorId } }).then((r) => r.data);
export const toggleOffline = () => api.post("/api/demo/toggle-offline").then((r) => r.data);
export const getDemoState = () => api.get("/api/demo/state").then((r) => r.data);
