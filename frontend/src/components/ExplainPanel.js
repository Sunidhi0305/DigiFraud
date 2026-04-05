import React from 'react';

const ExplainPanel = ({ result, type = 'transaction' }) => {
  if (!result) return null;

 const getColor = (verdict) => {
  if (verdict === 'FRAUD')      return '#C94C4C';
  if (verdict === 'SUSPICIOUS') return '#C9874C';
  if (verdict === 'REVIEW')     return '#C9A84C';
  return '#4CAF7D';
};

  const color = getColor(result.verdict);

  return (
    <div style={{
      background: '#111E35',
      border: `2px solid ${color}`,
      borderRadius: '12px',
      padding: '24px',
      marginTop: '16px',
      animation: 'fadeIn 0.3s ease'
    }}>
      {/* Verdict Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '16px'
      }}>
        <div>
          <div style={{
            fontSize: '32px',
            fontWeight: '800',
            color: color,
            letterSpacing: '-1px'
          }}>
            {result.verdict}
          </div>
          <div style={{ fontSize: '13px', color: '#6B7FA8' }}>
            Confidence: {result.confidence}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{
            fontSize: '36px',
            fontWeight: '800',
            color: color
          }}>
            {(result.risk_score * 100).toFixed(1)}%
          </div>
          <div style={{ fontSize: '12px', color: '#6B7FA8' }}>
            Risk Score
          </div>
        </div>
      </div>

      {/* Risk Bar */}
      <div style={{
        background: 'rgba(255,255,255,0.05)',
        borderRadius: '4px',
        height: '8px',
        marginBottom: '20px',
        overflow: 'hidden'
      }}>
        <div style={{
          width: `${result.risk_score * 100}%`,
          height: '100%',
          background: `linear-gradient(90deg, #00C9A7, ${color})`,
          borderRadius: '4px',
          transition: 'width 0.8s ease'
        }}/>
      </div>

      {/* Model Scores */}
      {result.model_scores && Object.keys(result.model_scores).length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <div style={{
            fontSize: '11px',
            color: '#6B7FA8',
            marginBottom: '10px',
            textTransform: 'uppercase',
            letterSpacing: '1px'
          }}>
            Model Breakdown
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {Object.entries(result.model_scores).map(([model, score]) => (
              <div key={model} style={{
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid #1C2E4A',
                borderRadius: '8px',
                padding: '10px 14px',
                flex: 1,
                minWidth: '100px',
                textAlign: 'center'
              }}>
                <div style={{
                  fontSize: '18px',
                  fontWeight: '700',
                  color: score > 0.5 ? '#FF4B6E' : '#00C9A7'
                }}>
                  {(score * 100).toFixed(1)}%
                </div>
                <div style={{
                  fontSize: '10px',
                  color: '#6B7FA8',
                  textTransform: 'uppercase',
                  marginTop: '2px'
                }}>
                  {model}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SHAP Explanation */}
      {result.explanation?.transaction &&
        Object.keys(result.explanation.transaction).length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <div style={{
            fontSize: '11px',
            color: '#6B7FA8',
            marginBottom: '10px',
            textTransform: 'uppercase',
            letterSpacing: '1px'
          }}>
            Why This Was Flagged (SHAP)
          </div>
          {Object.entries(result.explanation.transaction).map(([feat, val]) => (
            <div key={feat} style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              marginBottom: '8px'
            }}>
              <span style={{
                fontSize: '12px',
                color: '#D4DCF0',
                width: '160px',
                flexShrink: 0
              }}>
                {feat}
              </span>
              <div style={{
                flex: 1,
                height: '6px',
                background: 'rgba(255,255,255,0.05)',
                borderRadius: '3px',
                overflow: 'hidden'
              }}>
                <div style={{
                  width: `${Math.min(Math.abs(val) * 200, 100)}%`,
                  height: '100%',
                  background: val > 0 ? '#FF4B6E' : '#00C9A7',
                  borderRadius: '3px'
                }}/>
              </div>
              <span style={{
                fontSize: '11px',
                color: val > 0 ? '#FF4B6E' : '#00C9A7',
                width: '60px',
                textAlign: 'right'
              }}>
                {val > 0 ? '+' : ''}{val}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Text Indicators */}
      {result.explanation?.text_indicators?.length > 0 && (
        <div style={{ marginBottom: '20px' }}>
          <div style={{
            fontSize: '11px',
            color: '#6B7FA8',
            marginBottom: '10px',
            textTransform: 'uppercase',
            letterSpacing: '1px'
          }}>
            Fraud Indicators Detected
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {result.explanation.text_indicators.map(ind => (
              <span key={ind} style={{
                padding: '4px 12px',
                background: 'rgba(255,75,110,0.1)',
                border: '1px solid rgba(255,75,110,0.3)',
                borderRadius: '100px',
                fontSize: '12px',
                color: '#FF4B6E'
              }}>
                {ind}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Ring Alert */}
      {result.ring_id && (
        <div style={{
          background: 'rgba(255,75,110,0.08)',
          border: '1px solid rgba(255,75,110,0.3)',
          borderRadius: '10px',
          padding: '14px',
        }}>
          <div style={{
            fontSize: '13px',
            fontWeight: '700',
            color: '#FF4B6E',
            marginBottom: '6px'
          }}>
            🚨 Fraud Ring Detected: {result.ring_id}
          </div>
          {result.linked_accounts?.length > 0 && (
            <div style={{ fontSize: '12px', color: '#6B7FA8' }}>
              {result.linked_accounts.length} linked accounts flagged simultaneously
            </div>
          )}
          <div style={{
            fontSize: '11px',
            color: '#6B7FA8',
            marginTop: '6px'
          }}>
            Recommended: Block all linked accounts · Report to RBI CyberCell
          </div>
        </div>
      )}
    </div>
  );
};

export default ExplainPanel;