'use client';

import React, { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

interface CountUpProps {
  value: number;
  formatter?: (n: number) => string;
  duration?: number;
}

export function CountUp({ value, formatter, duration = 0.6 }: CountUpProps) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    const controls = animate(display, value, {
      duration,
      ease: 'easeOut',
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, duration, prefersReduced]); // eslint-disable-line react-hooks/exhaustive-deps

  return <span className="tabular-nums">{formatter ? formatter(display) : display}</span>;
}
