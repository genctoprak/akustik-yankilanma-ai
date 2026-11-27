const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    let msg = `API hatası (${res.status})`;
    try {
      const parsed = JSON.parse(text);
      msg = parsed.detail || msg;
    } catch {
      if (text) msg = text;
    }
    throw new Error(msg);
  }
  return res.json();
}

export function fetchMaterials() {
  return request('/materials');
}

export function runSimulation(payload) {
  return request('/simulate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runOptimization(payload) {
  return request('/optimize', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
