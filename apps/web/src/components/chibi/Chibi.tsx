import { useMemo } from 'react';
import { usePrefersReducedMotion } from '../../lib/reduced-motion';
import { buildChibi, type ChibiMood, type ChibiPose, type ChibiRole } from './chibi-parts';

export interface ChibiProps {
  role: ChibiRole;
  mood: ChibiMood;
  pose?: ChibiPose;
  /** Heavy lids and dark circles after a long run (spec/SPEC-chibi-theme.md). */
  tired?: boolean;
  /** Width in pixels; the height follows the 120×140 drawing. */
  size?: number;
  /** Hidden from screen readers, for a character inside a scene that has its own label. */
  decorative?: boolean;
}

/** A Chibi character (design/prototype/Chibi.dc.html), only shown in the Chibi theme. */
export function Chibi({
  role,
  mood,
  pose = 'stand',
  tired = false,
  size = 160,
  decorative = false,
}: ChibiProps) {
  const reduced = usePrefersReducedMotion();
  const drawing = useMemo(() => buildChibi({ role, mood, pose, tired }), [role, mood, pose, tired]);
  const { arm } = drawing;

  return (
    <svg
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : drawing.label}
      aria-hidden={decorative ? true : undefined}
      width={size}
      height={Math.round((size * 140) / 120)}
      viewBox="0 0 120 140"
      style={{ display: 'block', overflow: 'visible', flexShrink: 0 }}
    >
      <g>
        {!reduced && (
          <animateTransform
            attributeName="transform"
            type="translate"
            values={drawing.motion.values}
            dur={drawing.motion.dur}
            repeatCount="indefinite"
          />
        )}
        {drawing.layers.map((layer, i) => (
          <path
            key={i}
            d={layer.d}
            fill={layer.fill}
            stroke={layer.stroke}
            strokeWidth={layer.sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {arm && (
          <g>
            {!reduced && (
              <animateTransform
                attributeName="transform"
                type="rotate"
                values={arm.values}
                dur={arm.dur}
                repeatCount="indefinite"
              />
            )}
            <path d={arm.d} fill="none" stroke="#FFFFFF" strokeWidth={16} strokeLinecap="round" />
            <path d={arm.d} fill="none" stroke="#4A3B6B" strokeWidth={10.5} strokeLinecap="round" />
            <path d={arm.d} fill="none" stroke={arm.color} strokeWidth={7} strokeLinecap="round" />
            {arm.tool && (
              <path
                d={arm.tool}
                fill={arm.toolFill}
                stroke="#4A3B6B"
                strokeWidth={1.4}
                strokeLinejoin="round"
              />
            )}
            <path d={arm.hand} fill="#FFE6D8" stroke="#4A3B6B" strokeWidth={1.6} />
          </g>
        )}
      </g>
    </svg>
  );
}
