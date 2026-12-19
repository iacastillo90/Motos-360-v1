import { useState, useEffect, useCallback } from 'react';

interface UseNeonFlickerOptions {
  enabled?: boolean;
  baseIntervalMs?: number;
  randomFactor?: number;
}

export interface NeonFlickerState {
  isFlickering: boolean;
  isLit: boolean;
  intensity: number; // 0.0 to 1.0
  triggerBurst: () => void;
  togglePower: () => void;
}

/**
 * Custom Hook: useNeonFlicker
 * Controls realistic electric neon tube flickering behaviors, voltage transients,
 * and user-triggered spark bursts.
 */
export function useNeonFlicker(options: UseNeonFlickerOptions = {}): NeonFlickerState {
  const {
    enabled = true,
    baseIntervalMs = 4500,
  } = options;

  const [isLit, setIsLit] = useState(true);
  const [isFlickering, setIsFlickering] = useState(false);
  const [intensity, setIntensity] = useState(1);

  // Trigger quick electrical ignition burst
  const triggerBurst = useCallback(() => {
    if (!enabled) return;
    setIsFlickering(true);
    
    // Quick burst cycle
    setIntensity(0.3);
    setTimeout(() => setIntensity(1), 60);
    setTimeout(() => setIntensity(0.4), 140);
    setTimeout(() => setIntensity(1), 220);
    setTimeout(() => setIntensity(0.85), 320);
    setTimeout(() => {
      setIntensity(1);
      setIsFlickering(false);
    }, 450);
  }, [enabled]);

  // Periodic subtle voltage micro-dip simulating real shop garage neon
  useEffect(() => {
    if (!enabled || !isLit) return;

    let timer: NodeJS.Timeout;

    const scheduleFlicker = () => {
      const delay = baseIntervalMs + (Math.random() * 3000 - 1500);
      timer = setTimeout(() => {
        setIsFlickering(true);
        setIntensity(0.65);

        setTimeout(() => {
          setIntensity(0.9);
          setTimeout(() => {
            setIntensity(1);
            setIsFlickering(false);
            scheduleFlicker();
          }, 80);
        }, 50);
      }, delay);
    };

    scheduleFlicker();

    return () => clearTimeout(timer);
  }, [enabled, isLit, baseIntervalMs]);

  const togglePower = useCallback(() => {
    setIsLit((prev) => !prev);
    if (!isLit) {
      triggerBurst();
    }
  }, [isLit, triggerBurst]);

  return {
    isFlickering,
    isLit,
    intensity: isLit ? intensity : 0,
    triggerBurst,
    togglePower,
  };
}
