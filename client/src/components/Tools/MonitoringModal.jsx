import { useEffect, useState } from 'react';
import { Activity, X } from 'lucide-react';
import { aiService } from '../../services/aiService';
import { getProviderLabel } from '../../utils/formatters';

export default function MonitoringModal({ onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    aiService
      .getMonitoring()
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Activity size={17} /> Token Usage & API Monitoring
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          {loading ? (
            <div style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>Loading metrics...</div>
          ) : data ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                <div className="suggestion-card" style={{ cursor: 'default' }}>
                  <span>Total Tokens Used</span>
                  <strong style={{ fontSize: 20 }}>{(data.tokenUsage?.totalTokens || 0).toLocaleString()}</strong>
                </div>
                <div className="suggestion-card" style={{ cursor: 'default' }}>
                  <span>Prompt Tokens</span>
                  <strong style={{ fontSize: 20 }}>{(data.tokenUsage?.totalPromptTokens || 0).toLocaleString()}</strong>
                </div>
                <div className="suggestion-card" style={{ cursor: 'default' }}>
                  <span>Completion Tokens</span>
                  <strong style={{ fontSize: 20 }}>{(data.tokenUsage?.totalCompletionTokens || 0).toLocaleString()}</strong>
                </div>
                <div className="suggestion-card" style={{ cursor: 'default' }}>
                  <span>Daily Requests</span>
                  <strong style={{ fontSize: 20 }}>
                    {data.tokenUsage?.dailyRequests || 0} / {data.dailyLimit}
                  </strong>
                </div>
              </div>

              <div>
                <strong style={{ fontSize: 13 }}>Recent Provider Requests & Fallbacks</strong>
                <div style={{ overflowX: 'auto', marginTop: 8 }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: 6 }}>Provider</th>
                        <th style={{ padding: 6 }}>Model</th>
                        <th style={{ padding: 6 }}>Status</th>
                        <th style={{ padding: 6 }}>Tokens</th>
                        <th style={{ padding: 6 }}>Latency</th>
                        <th style={{ padding: 6 }}>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.recentLogs || []).map((log) => (
                        <tr key={log._id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: 6 }}>{getProviderLabel(log.provider)}</td>
                          <td style={{ padding: 6 }}>{log.model || '-'}</td>
                          <td style={{ padding: 6 }}>
                            <span
                              style={{
                                color:
                                  log.status === 'success'
                                    ? 'var(--success)'
                                    : log.status === 'fallback'
                                    ? 'var(--warning)'
                                    : 'var(--danger)',
                                fontWeight: 600,
                              }}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td style={{ padding: 6 }}>{log.totalTokens || 0}</td>
                          <td style={{ padding: 6 }}>{log.latencyMs ? `${log.latencyMs} ms` : '-'}</td>
                          <td style={{ padding: 6, color: 'var(--text-muted)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {log.errorMessage || (log.fallbackFrom ? `Fallback from ${getProviderLabel(log.fallbackFrom)}` : log.endpoint)}
                          </td>
                        </tr>
                      ))}
                      {(data.recentLogs || []).length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ padding: 12, textAlign: 'center', color: 'var(--text-muted)' }}>
                            No API requests logged yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load monitoring data.</div>
          )}
        </div>
      </div>
    </div>
  );
}
