import os from 'node:os';

export class PawsnoraBridgeCloudClient {
  constructor({ apiBaseUrl, organizationId, bridgeToken, version = '1.0.0' }) {
    this.apiBaseUrl = apiBaseUrl.replace(/\/+$/, '');
    this.organizationId = organizationId;
    this.bridgeToken = bridgeToken;
    this.version = version;
  }

  async post(path, body) {
    const res = await fetch(`${this.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Organization-Id': this.organizationId,
        'X-Bridge-Token': this.bridgeToken,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    return res.json();
  }

  async sendHeartbeat(devices = []) {
    return this.post('/hardware/bridge/heartbeat', {
      bridge_version: this.version,
      bridge_host: os.hostname(),
      devices,
    });
  }

  async logDeviceEvent({ deviceCode, eventType, status, payloadSummary }) {
    return this.post('/hardware/bridge/events', {
      device_code: deviceCode,
      event_type: eventType,
      status,
      payload_summary: payloadSummary,
    });
  }
}
