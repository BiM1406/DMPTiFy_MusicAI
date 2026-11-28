'use client';

import React, { useEffect, useState, type CSSProperties } from 'react';
import { useProUiStore } from '../../store/useProUiStore';
import { useAudioStore } from '../../store/useAudioStore';

/**
 * Four-edge GPU-composited ambient lighting reacting to track accent color and BPM.
 * Implements Pause-to-Dark when paused, hidden tab, disabled layer, or low-power mode,
 * plus a 1-beat opacity dip during track crossfade handshakes.
 */
export const ProEdgeLight: React.FC = () => {
  const isProStageOpen = useProUiStore((s) => s.isProStageOpen);
  const showEdgeLight = useProUiStore((s) => s.showEdgeLight);
  const lowPowerMode = useProUiStore((s) => s.lowPowerMode);
  const edgeIntensity = useProUiStore((s) => s.edgeIntensity);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const isCrossfading = useAudioStore((s) => s.isCrossfading);

  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const isActive =
    isProStageOpen &&
    showEdgeLight &&
    !lowPowerMode &&
    edgeIntensity > 0 &&
    isPlaying &&
    !isTabHidden;

  const edgeMorphStyle: CSSProperties = {
    transitionProperty: '--pro-edge-color',
    transitionDuration: '700ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  };

  return (
    <div
      aria-hidden="true"
      data-pro-edge-light
      data-edge-active={isActive ? 'true' : 'false'}
      className={`pointer-events-none fixed inset-0 z-[60] overflow-hidden transition-opacity duration-500 ease-out motion-reduce:transition-none ${
        isActive ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Intensity wrapper driven by --pro-edge-opacity */}
      <div
        className="absolute inset-0"
        style={{ opacity: 'var(--pro-edge-opacity, 0.75)' }}
      >
        {/* 1-beat opacity dip during track crossfade handshake */}
        <div
          style={{ transitionDuration: 'calc(var(--pro-beat-duration, 0.8s) * 0.5)' }}
          className={`absolute inset-0 transition-[opacity,transform] ease-out motion-reduce:transition-none ${
            isCrossfading ? 'scale-[0.985] opacity-25' : 'scale-100 opacity-100'
          }`}
        >
          {/* BPM pulse layer (GPU opacity & transform via .pro-edge-pulse) */}
          <div
            className={`pro-edge-pulse absolute inset-0 motion-reduce:animate-none ${
              isActive ? '' : 'pro-edge-paused'
            }`}
          >
            {/* Top edge glow */}
            <div
              className="absolute inset-x-0 top-0 h-28 opacity-35 sm:h-36"
              style={{
                ...edgeMorphStyle,
                backgroundImage:
                  'linear-gradient(to bottom, var(--pro-edge-color), transparent)',
              }}
            />
            {/* Bottom edge glow */}
            <div
              className="absolute inset-x-0 bottom-0 h-32 opacity-40 sm:h-44"
              style={{
                ...edgeMorphStyle,
                backgroundImage:
                  'linear-gradient(to top, var(--pro-edge-color), transparent)',
              }}
            />
            {/* Left edge glow */}
            <div
              className="absolute inset-y-0 left-0 w-20 opacity-30 sm:w-32"
              style={{
                ...edgeMorphStyle,
                backgroundImage:
                  'linear-gradient(to right, var(--pro-edge-color), transparent)',
              }}
            />
            {/* Right edge glow */}
            <div
              className="absolute inset-y-0 right-0 w-20 opacity-30 sm:w-32"
              style={{
                ...edgeMorphStyle,
                backgroundImage:
                  'linear-gradient(to left, var(--pro-edge-color), transparent)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
