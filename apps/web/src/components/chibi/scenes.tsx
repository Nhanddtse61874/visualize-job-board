import { createContext, useContext, type CSSProperties, type ReactNode, type SVGProps } from 'react';

/*
 * The eight activity scenes of design/prototype/ChibiScene.dc.html, drawn on a 240×160 view box.
 * Generated from the prototype's markup; the drawings that animate from the start rest on their last
 * frame, so the scene still reads when the system asks for reduced motion and nothing moves.
 */

/** False while the system asks for reduced motion: the SVG animations are then left out. */
export const MotionContext = createContext(true);

function Anim(props: SVGProps<SVGAnimateElement>) {
  return useContext(MotionContext) ? <animate {...props} /> : null;
}
function AnimT(props: SVGProps<SVGAnimateTransformElement>) {
  return useContext(MotionContext) ? <animateTransform {...props} /> : null;
}
function AnimM(props: SVGProps<SVGAnimateMotionElement>) {
  return useContext(MotionContext) ? <animateMotion {...props} /> : null;
}

const BACK: CSSProperties = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' };
const FRONT: CSSProperties = { ...BACK, overflow: 'visible' };

/** Where the character sits: behind a desk, or standing beside a board. */
export const SEATED: CSSProperties = { position: 'absolute', left: '30%', top: '12.5%' };
export const STANDING: CSSProperties = { position: 'absolute', left: '18.3%', top: '13.75%' };

export interface SceneProps {
  /** Draws the character in a pose at a place of the scene. */
  figure: (pose: 'type' | 'draw', box: CSSProperties) => ReactNode;
  tired: boolean;
  /** How long the run has been going, shown with the coffee when tired. */
  elapsed: string;
}

/** Develop codes at a laptop; tired after a long run: coffee and the time run so far. */
export function CodeScene({ figure, tired, elapsed }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M40 150 a80 6 0 1 0 160 0 a80 6 0 1 0 -160 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M102 62 h36 a14 14 0 0 1 14 14 v44 h-64 v-44 a14 14 0 0 1 14 -14 Z"
          fill="#EDE6FF"
          stroke="#4A3B6B"
          strokeWidth="1.6"
        ></path>
      </svg>
      {figure('type', SEATED)}
      <svg viewBox="0 0 240 160" aria-hidden="true" style={FRONT}>
        <path d="M94 92 L106 68 L134 68 L146 92 Z" fill="#9EE6FF" opacity="0.14">
          <Anim attributeName="opacity" values="0.08;0.22;0.08" dur="1.6s" repeatCount="indefinite"></Anim>
        </path>
        <path
          d="M30 120 h8 v32 h-8 Z M202 120 h8 v32 h-8 Z"
          fill="#E8C49C"
          stroke="#4A3B6B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        ></path>
        <path
          d="M24 112 h192 a4 4 0 0 1 4 4 v4 h-200 v-4 a4 4 0 0 1 4 -4 Z"
          fill="#F6D9B8"
          stroke="#4A3B6B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        ></path>
        <path
          d="M96 90 h48 a4 4 0 0 1 4 4 v18 h-56 v-18 a4 4 0 0 1 4 -4 Z"
          fill="#C9CED8"
          stroke="#4A3B6B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        ></path>
        <path
          d="M86 112 h68 l-4 4 h-60 Z"
          fill="#B8BED0"
          stroke="#4A3B6B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        ></path>
        <path d="M120 106 l-4.5 -4.5 a2.6 2.6 0 0 1 4.5 -3 a2.6 2.6 0 0 1 4.5 3 Z" fill="#F27BA8"></path>
        <path
          d="M90 90 l-5 -3 M88 96 h-6"
          fill="none"
          stroke="#8B6CF0"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <Anim attributeName="opacity" values="1;0;1" dur="0.32s" repeatCount="indefinite"></Anim>
        </path>
        <path
          d="M150 90 l5 -3 M152 96 h6"
          fill="none"
          stroke="#8B6CF0"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <Anim attributeName="opacity" values="0;1;0" dur="0.32s" repeatCount="indefinite"></Anim>
        </path>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 0;0 -24"
            dur="2.4s"
            repeatCount="indefinite"
          ></AnimT>
          <text
            x="152"
            y="84"
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize="9"
            fontWeight="700"
            fill="#6C4FD8"
          >
            &lt;/&gt;
            <Anim attributeName="opacity" values="0;1;1;0" dur="2.4s" repeatCount="indefinite"></Anim>
          </text>
        </g>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 0;0 -24"
            dur="2.4s"
            begin="0.8s"
            repeatCount="indefinite"
          ></AnimT>
          <text
            x="70"
            y="82"
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize="9"
            fontWeight="700"
            fill="#1F9E8F"
            opacity="0"
          >
            {'{ }'}
            <Anim
              attributeName="opacity"
              values="0;1;1;0"
              dur="2.4s"
              begin="0.8s"
              repeatCount="indefinite"
            ></Anim>
          </text>
        </g>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 0;0 -24"
            dur="2.4s"
            begin="1.6s"
            repeatCount="indefinite"
          ></AnimT>
          <text
            x="160"
            y="66"
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize="8"
            fontWeight="700"
            fill="#D9539A"
            opacity="0"
          >
            ( );
            <Anim
              attributeName="opacity"
              values="0;1;1;0"
              dur="2.4s"
              begin="1.6s"
              repeatCount="indefinite"
            ></Anim>
          </text>
        </g>
      </svg>
      {tired && (
        <svg viewBox="0 0 240 160" aria-hidden="true" style={FRONT}>
          <path
            d="M44 98 h14 v11 a3 3 0 0 1 -3 3 h-8 a3 3 0 0 1 -3 -3 Z"
            fill="#FFFFFF"
            stroke="#4A3B6B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          ></path>
          <path d="M58 101 a4 4 0 0 1 0 8" fill="none" stroke="#4A3B6B" strokeWidth="1.5"></path>
          <path d="M44.5 99 a6.5 1.6 0 1 0 13 0 a6.5 1.6 0 1 0 -13 0 Z" fill="#8A5A3C"></path>
          <path
            d="M49 94 q-3 -4 0 -8 q3 -4 0 -8 M54 94 q-3 -4 0 -8 q3 -4 0 -8"
            fill="none"
            stroke="#B8B0D6"
            strokeWidth="1.6"
            strokeLinecap="round"
          >
            <Anim attributeName="opacity" values="0.9;0.2;0.9" dur="2s" repeatCount="indefinite"></Anim>
          </path>
          <path
            d="M176 58 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z M181 55 v3 l2 1.5"
            fill="none"
            stroke="#9A5A06"
            strokeWidth="1.4"
            strokeLinecap="round"
          ></path>
          <text
            x="189"
            y="61"
            fontFamily="Nunito, system-ui, sans-serif"
            fontSize="8.5"
            fontWeight="800"
            fill="#9A5A06"
          >
            {elapsed}
          </text>
        </svg>
      )}
    </>
  );
}

/** Planner draws the plan on a whiteboard; done lines get a tick. */
export function PlanScene({ figure }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M30 150 a90 6 0 1 0 180 0 a90 6 0 1 0 -180 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M142 98 L132 150 M206 98 L216 150 M174 98 V146"
          fill="none"
          stroke="#B07A52"
          strokeWidth="3"
          strokeLinecap="round"
        ></path>
        <path
          d="M130 14 h88 a6 6 0 0 1 6 6 v72 a6 6 0 0 1 -6 6 h-88 a6 6 0 0 1 -6 -6 v-72 a6 6 0 0 1 6 -6 Z"
          fill="#FFFFFF"
          stroke="#4A3B6B"
          strokeWidth="1.8"
        ></path>
        <path d="M122 98 h104" fill="none" stroke="#4A3B6B" strokeWidth="2.4" strokeLinecap="round"></path>
        <text
          x="134"
          y="29"
          fontFamily="'Baloo 2', Nunito, sans-serif"
          fontSize="10"
          fontWeight="800"
          fill="#4A3B6B"
        >
          PLAN · kỳ này
        </text>
        <path d="M200 20 h18 v16 h-18 Z" fill="#FFE8A3" stroke="#4A3B6B" strokeWidth="1.2"></path>
        <path
          d="M134 38 h8 v8 h-8 Z M134 56 h8 v8 h-8 Z M134 74 h8 v8 h-8 Z"
          fill="none"
          stroke="#4A3B6B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        ></path>
        <path
          d="M148 42 h62"
          fill="none"
          stroke="#8B6CF0"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="62"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="62;0;0"
            keyTimes="0;0.4;1"
            dur="3.6s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M148 60 h48"
          fill="none"
          stroke="#8B6CF0"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="62"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="62;62;0;0"
            keyTimes="0;0.3;0.65;1"
            dur="3.6s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M148 78 h56"
          fill="none"
          stroke="#8B6CF0"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="62"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="62;62;0;0"
            keyTimes="0;0.6;0.92;1"
            dur="3.6s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M135.5 42 l2.5 3 l5 -6"
          fill="none"
          stroke="#2BB673"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.4;0.45;1"
            dur="3.6s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M135.5 60 l2.5 3 l5 -6"
          fill="none"
          stroke="#2BB673"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.65;0.7;1"
            dur="3.6s"
            repeatCount="indefinite"
          ></Anim>
        </path>
      </svg>
      {figure('draw', STANDING)}
    </>
  );
}

/** Scribe writes in a notebook. */
export function WriteScene({ figure }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M40 150 a80 6 0 1 0 160 0 a80 6 0 1 0 -160 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M102 62 h36 a14 14 0 0 1 14 14 v44 h-64 v-44 a14 14 0 0 1 14 -14 Z"
          fill="#DDF6F3"
          stroke="#4A3B6B"
          strokeWidth="1.6"
        ></path>
      </svg>
      {figure('type', SEATED)}
      <svg viewBox="0 0 240 160" aria-hidden="true" style={FRONT}>
        <path
          d="M30 120 h8 v32 h-8 Z M202 120 h8 v32 h-8 Z"
          fill="#E8C49C"
          stroke="#4A3B6B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        ></path>
        <path
          d="M24 112 h192 a4 4 0 0 1 4 4 v4 h-200 v-4 a4 4 0 0 1 4 -4 Z"
          fill="#F6D9B8"
          stroke="#4A3B6B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        ></path>
        <path
          d="M84 106 Q102 100 120 106 Q138 100 156 106 L156 117 Q138 111 120 117 Q102 111 84 117 Z"
          fill="#FFFFFF"
          stroke="#4A3B6B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        ></path>
        <path d="M120 106 V117" fill="none" stroke="#4A3B6B" strokeWidth="1.2"></path>
        <path
          d="M90 108 q12 -3 24 0 M90 111.5 q12 -3 20 0"
          fill="none"
          stroke="#B8B0D6"
          strokeWidth="1.3"
          strokeLinecap="round"
        ></path>
        <path
          d="M126 108 q12 -3 24 0"
          fill="none"
          stroke="#2F8F86"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeDasharray="26"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="26;0;0"
            keyTimes="0;0.7;1"
            dur="1.8s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 0;22 -1;22 -1"
            keyTimes="0;0.7;1"
            dur="1.8s"
            repeatCount="indefinite"
          ></AnimT>
          <path
            d="M126 108 L136 92 C140 86 146 82 150 82 C150 88 144 96 138 100 Z"
            fill="#FFFFFF"
            stroke="#4A3B6B"
            strokeWidth="1.3"
            strokeLinejoin="round"
          ></path>
          <path d="M126 108 L144 88" fill="none" stroke="#4A3B6B" strokeWidth="1"></path>
        </g>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 0;0 -20"
            dur="2.6s"
            repeatCount="indefinite"
          ></AnimT>
          <text
            x="158"
            y="86"
            fontFamily="'Baloo 2', Nunito, sans-serif"
            fontSize="10"
            fontWeight="800"
            fill="#2F8F86"
          >
            Aa<Anim attributeName="opacity" values="0;1;1;0" dur="2.6s" repeatCount="indefinite"></Anim>
          </text>
        </g>
      </svg>
    </>
  );
}

/** QA sweeps a magnifier down the test report. */
export function TestScene({ figure }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M30 150 a90 6 0 1 0 180 0 a90 6 0 1 0 -180 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M136 14 h80 a8 8 0 0 1 8 8 v100 a8 8 0 0 1 -8 8 h-80 a8 8 0 0 1 -8 -8 v-100 a8 8 0 0 1 8 -8 Z"
          fill="#FFFFFF"
          stroke="#4A3B6B"
          strokeWidth="1.8"
        ></path>
        <text
          x="138"
          y="29"
          fontFamily="'JetBrains Mono', ui-monospace, monospace"
          fontSize="7.5"
          fontWeight="700"
          fill="#4A3B6B"
        >
          test-report
        </text>
        <path
          d="M156 41 h52 M156 57 h44 M156 73 h50 M156 89 h40 M156 105 h46"
          fill="none"
          stroke="#DCD6EC"
          strokeWidth="2.4"
          strokeLinecap="round"
        ></path>
        <path
          d="M141 41 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z"
          fill="#DDF5E8"
          stroke="#2BB673"
          strokeWidth="1.4"
        >
          <Anim
            attributeName="opacity"
            values="0;1;1"
            keyTimes="0;0.12;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M141 57 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z"
          fill="#DDF5E8"
          stroke="#2BB673"
          strokeWidth="1.4"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.28;0.32;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M141 73 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z"
          fill="#FFE1E6"
          stroke="#E5484D"
          strokeWidth="1.4"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.48;0.52;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M141 89 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z"
          fill="#DDF5E8"
          stroke="#2BB673"
          strokeWidth="1.4"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.68;0.72;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M141 105 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 Z"
          fill="#DDF5E8"
          stroke="#2BB673"
          strokeWidth="1.4"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.88;0.92;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
      </svg>
      {figure('draw', STANDING)}
      <svg viewBox="0 0 240 160" aria-hidden="true" style={FRONT}>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 0;0 64;0 0"
            dur="4s"
            repeatCount="indefinite"
          ></AnimT>
          <path d="M190 52 L200 62" fill="none" stroke="#4A3B6B" strokeWidth="4" strokeLinecap="round"></path>
          <path
            d="M170 41 a12 12 0 1 0 24 0 a12 12 0 1 0 -24 0 Z"
            fill="rgba(227,242,255,0.55)"
            stroke="#4A3B6B"
            strokeWidth="2.4"
          ></path>
          <path
            d="M176 36 q3 -4 8 -4"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
          ></path>
        </g>
      </svg>
    </>
  );
}

/** Supervisor stamps the evaluation. */
export function GradeScene({ figure }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M40 150 a80 6 0 1 0 160 0 a80 6 0 1 0 -160 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M102 62 h36 a14 14 0 0 1 14 14 v44 h-64 v-44 a14 14 0 0 1 14 -14 Z"
          fill="#FDE7F3"
          stroke="#4A3B6B"
          strokeWidth="1.6"
        ></path>
      </svg>
      {figure('type', SEATED)}
      <svg viewBox="0 0 240 160" aria-hidden="true" style={FRONT}>
        <path
          d="M30 120 h8 v32 h-8 Z M202 120 h8 v32 h-8 Z"
          fill="#E8C49C"
          stroke="#4A3B6B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        ></path>
        <path
          d="M24 112 h192 a4 4 0 0 1 4 4 v4 h-200 v-4 a4 4 0 0 1 4 -4 Z"
          fill="#F6D9B8"
          stroke="#4A3B6B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        ></path>
        <path
          d="M92 103 L146 103 L152 114 L86 114 Z"
          fill="#FFFFFF"
          stroke="#4A3B6B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        ></path>
        <path
          d="M96 106.5 h20 M95 110 h14"
          fill="none"
          stroke="#DCD6EC"
          strokeWidth="1.2"
          strokeLinecap="round"
        ></path>
        <path
          d="M126.5 109 a6 3.8 0 1 0 12 0 a6 3.8 0 1 0 -12 0 Z M129.5 109 l2 2 l4 -3.4"
          fill="none"
          stroke="#E5484D"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.5;0.52;1"
            dur="1.6s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 -14;0 -14;0 0;0 -14"
            keyTimes="0;0.4;0.5;1"
            dur="1.6s"
            repeatCount="indefinite"
          ></AnimT>
          <path
            d="M129.5 89 h6 v12 h-6 Z"
            fill="#B07A52"
            stroke="#4A3B6B"
            strokeWidth="1.3"
            strokeLinejoin="round"
          ></path>
          <path
            d="M128.5 87 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 Z"
            fill="#B07A52"
            stroke="#4A3B6B"
            strokeWidth="1.3"
          ></path>
          <path
            d="M124.5 101 h16 a2 2 0 0 1 2 2 v3 h-20 v-3 a2 2 0 0 1 2 -2 Z"
            fill="#F06A7A"
            stroke="#4A3B6B"
            strokeWidth="1.3"
            strokeLinejoin="round"
          ></path>
        </g>
        <path
          d="M150 92 Q151 95 154 96 Q151 97 150 100 Q149 97 146 96 Q149 95 150 92 Z M116 90 Q116.8 92.2 119 93 Q116.8 93.8 116 96 Q115.2 93.8 113 93 Q115.2 92.2 116 90 Z"
          fill="#FFD25A"
          stroke="#4A3B6B"
          strokeWidth="1"
          opacity="0"
        >
          <Anim
            attributeName="opacity"
            values="0;0;1;0"
            keyTimes="0;0.5;0.6;1"
            dur="1.6s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <g>
          <AnimT
            attributeName="transform"
            type="translate"
            values="0 0;0 0;0 -14"
            keyTimes="0;0.5;1"
            dur="1.6s"
            repeatCount="indefinite"
          ></AnimT>
          <text
            x="154"
            y="88"
            fontFamily="'Baloo 2', Nunito, sans-serif"
            fontSize="9"
            fontWeight="800"
            fill="#D9539A"
            opacity="0"
          >
            PE3
            <Anim
              attributeName="opacity"
              values="0;0;1;0"
              keyTimes="0;0.5;0.62;1"
              dur="1.6s"
              repeatCount="indefinite"
            ></Anim>
          </text>
        </g>
      </svg>
    </>
  );
}

/** Assistant files the inbox into folders. */
export function SortScene({ figure }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M30 150 a90 6 0 1 0 180 0 a90 6 0 1 0 -180 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M34 90 h30 v6 h-30 Z M36 86 h28 v4 h-28 Z"
          fill="#FFFFFF"
          stroke="#4A3B6B"
          strokeWidth="1.2"
          strokeLinejoin="round"
        ></path>
        <path
          d="M24 96 h52 l-4 16 h-44 Z"
          fill="#EDE6FF"
          stroke="#4A3B6B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        ></path>
        <text
          x="36"
          y="107"
          fontFamily="'JetBrains Mono', ui-monospace, monospace"
          fontSize="7.5"
          fontWeight="700"
          fill="#4A3B6B"
        >
          inbox
        </text>
        <path
          d="M166 34 h18 l4 4 h34 v20 h-56 Z"
          fill="#E3DAFF"
          stroke="#4A3B6B"
          strokeWidth="1.5"
          strokeLinejoin="round"
        ></path>
        <path
          d="M166 62 h18 l4 4 h34 v20 h-56 Z"
          fill="#CFF3EE"
          stroke="#4A3B6B"
          strokeWidth="1.5"
          strokeLinejoin="round"
        ></path>
        <path
          d="M166 90 h18 l4 4 h34 v20 h-56 Z"
          fill="#FFEBC2"
          stroke="#4A3B6B"
          strokeWidth="1.5"
          strokeLinejoin="round"
        ></path>
        <text
          x="172"
          y="52"
          fontFamily="Nunito, system-ui, sans-serif"
          fontSize="8.5"
          fontWeight="800"
          fill="#4A3B6B"
        >
          Họp
        </text>
        <text
          x="172"
          y="80"
          fontFamily="Nunito, system-ui, sans-serif"
          fontSize="8.5"
          fontWeight="800"
          fill="#4A3B6B"
        >
          Ghi chú
        </text>
        <text
          x="172"
          y="108"
          fontFamily="Nunito, system-ui, sans-serif"
          fontSize="8.5"
          fontWeight="800"
          fill="#4A3B6B"
        >
          1on1
        </text>
      </svg>
      {figure('type', SEATED)}
      <svg viewBox="0 0 240 160" aria-hidden="true" style={FRONT}>
        <g opacity="0">
          <AnimM path="M0 0 Q60 -150 138 -46" dur="2.4s" repeatCount="indefinite"></AnimM>
          <Anim
            attributeName="opacity"
            values="0;1;1;0"
            keyTimes="0;0.08;0.85;1"
            dur="2.4s"
            repeatCount="indefinite"
          ></Anim>
          <path
            d="M44 80 h9 l3 3 v11 h-12 Z"
            fill="#FFFFFF"
            stroke="#4A3B6B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          ></path>
          <path
            d="M46.5 86 h7 M46.5 89 h5"
            fill="none"
            stroke="#8B6CF0"
            strokeWidth="1"
            strokeLinecap="round"
          ></path>
        </g>
        <g opacity="0">
          <AnimM path="M0 0 Q60 -140 138 -18" dur="2.4s" begin="0.8s" repeatCount="indefinite"></AnimM>
          <Anim
            attributeName="opacity"
            values="0;1;1;0"
            keyTimes="0;0.08;0.85;1"
            dur="2.4s"
            begin="0.8s"
            repeatCount="indefinite"
          ></Anim>
          <path
            d="M44 80 h9 l3 3 v11 h-12 Z"
            fill="#FFFFFF"
            stroke="#4A3B6B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          ></path>
          <path
            d="M46.5 86 h7 M46.5 89 h5"
            fill="none"
            stroke="#1F9E8F"
            strokeWidth="1"
            strokeLinecap="round"
          ></path>
        </g>
        <g opacity="0">
          <AnimM path="M0 0 Q60 -130 138 10" dur="2.4s" begin="1.6s" repeatCount="indefinite"></AnimM>
          <Anim
            attributeName="opacity"
            values="0;1;1;0"
            keyTimes="0;0.08;0.85;1"
            dur="2.4s"
            begin="1.6s"
            repeatCount="indefinite"
          ></Anim>
          <path
            d="M44 80 h9 l3 3 v11 h-12 Z"
            fill="#FFFFFF"
            stroke="#4A3B6B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          ></path>
          <path
            d="M46.5 86 h7 M46.5 89 h5"
            fill="none"
            stroke="#C77A12"
            strokeWidth="1"
            strokeLinecap="round"
          ></path>
        </g>
      </svg>
    </>
  );
}

/** Team Lead splits the parent ticket into sticky notes. */
export function BreakdownScene({ figure }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M30 150 a90 6 0 1 0 180 0 a90 6 0 1 0 -180 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M142 112 L134 150 M210 112 L218 150"
          fill="none"
          stroke="#B07A52"
          strokeWidth="3"
          strokeLinecap="round"
        ></path>
        <path
          d="M130 12 h88 a6 6 0 0 1 6 6 v88 a6 6 0 0 1 -6 6 h-88 a6 6 0 0 1 -6 -6 v-88 a6 6 0 0 1 6 -6 Z"
          fill="#F2D7B5"
          stroke="#4A3B6B"
          strokeWidth="1.8"
        ></path>
        <path
          d="M140 20 h68 v18 h-68 Z"
          fill="#FFFFFF"
          stroke="#4A3B6B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        ></path>
        <text
          x="146"
          y="32.5"
          fontFamily="'JetBrains Mono', ui-monospace, monospace"
          fontSize="8"
          fontWeight="700"
          fill="#4A3B6B"
        >
          PROJ-140
        </text>
        <path
          d="M174 38 V44 M154 44 H194"
          fill="none"
          stroke="#B07A52"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        ></path>
        <g>
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.1;0.15;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
          <path
            d="M138 48 h32 v24 h-32 Z"
            fill="#FFE8A3"
            stroke="#4A3B6B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          ></path>
          <path d="M152 50 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" fill="#F06A7A"></path>
          <text
            x="146"
            y="65"
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize="8"
            fontWeight="700"
            fill="#4A3B6B"
          >
            142
          </text>
        </g>
        <g>
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.3;0.35;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
          <path
            d="M178 48 h32 v24 h-32 Z"
            fill="#FDD3E6"
            stroke="#4A3B6B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          ></path>
          <path d="M192 50 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" fill="#F06A7A"></path>
          <text
            x="186"
            y="65"
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize="8"
            fontWeight="700"
            fill="#4A3B6B"
          >
            147
          </text>
        </g>
        <g>
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.5;0.55;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
          <path
            d="M138 78 h32 v24 h-32 Z"
            fill="#CFF3E3"
            stroke="#4A3B6B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          ></path>
          <path d="M152 80 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" fill="#F06A7A"></path>
          <text
            x="146"
            y="95"
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize="8"
            fontWeight="700"
            fill="#4A3B6B"
          >
            149
          </text>
        </g>
        <g>
          <Anim
            attributeName="opacity"
            values="0;0;1;1"
            keyTimes="0;0.7;0.75;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
          <path
            d="M178 78 h32 v24 h-32 Z"
            fill="#E3DAFF"
            stroke="#4A3B6B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          ></path>
          <path d="M192 80 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" fill="#F06A7A"></path>
          <text
            x="186"
            y="95"
            fontFamily="'JetBrains Mono', ui-monospace, monospace"
            fontSize="8"
            fontWeight="700"
            fill="#4A3B6B"
          >
            152
          </text>
        </g>
      </svg>
      {figure('draw', STANDING)}
    </>
  );
}

/** Design paints a wireframe on an easel. */
export function DesignScene({ figure }: SceneProps) {
  return (
    <>
      <svg viewBox="0 0 240 160" aria-hidden="true" style={BACK}>
        <path d="M30 150 a90 6 0 1 0 180 0 a90 6 0 1 0 -180 0 Z" fill="rgba(74,59,107,0.10)"></path>
        <path
          d="M150 100 L136 150 M200 100 L214 150 M175 100 V146"
          fill="none"
          stroke="#B07A52"
          strokeWidth="3"
          strokeLinecap="round"
        ></path>
        <path
          d="M132 14 h88 a4 4 0 0 1 4 4 v78 a4 4 0 0 1 -4 4 h-88 a4 4 0 0 1 -4 -4 v-78 a4 4 0 0 1 4 -4 Z"
          fill="#FFFDF8"
          stroke="#4A3B6B"
          strokeWidth="1.8"
        ></path>
        <path d="M126 101 h100" fill="none" stroke="#4A3B6B" strokeWidth="2.4" strokeLinecap="round"></path>
        <path
          d="M138 24 h76"
          fill="none"
          stroke="#B3A6FF"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="76"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="76;0;0"
            keyTimes="0;0.2;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M138 34 h34 v26 h-34 Z"
          fill="none"
          stroke="#F27BA8"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeDasharray="120"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="120;120;0;0"
            keyTimes="0;0.2;0.45;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M180 34 h34 v26 h-34 Z"
          fill="none"
          stroke="#4FD1C5"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeDasharray="120"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="120;120;0;0"
            keyTimes="0;0.35;0.6;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M150 80 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0"
          fill="none"
          stroke="#F2B33D"
          strokeWidth="2"
          strokeDasharray="51"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="51;51;0;0"
            keyTimes="0;0.55;0.75;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M174 76 h38 M174 84 h28"
          fill="none"
          stroke="#B8B0D6"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="40"
          strokeDashoffset="0"
        >
          <Anim
            attributeName="stroke-dashoffset"
            values="40;40;0;0"
            keyTimes="0;0.7;0.9;1"
            dur="4s"
            repeatCount="indefinite"
          ></Anim>
        </path>
        <path
          d="M200 140 a14 7 0 1 0 28 0 a14 7 0 1 0 -28 0 Z"
          fill="#F6D9B8"
          stroke="#4A3B6B"
          strokeWidth="1.4"
        ></path>
        <path d="M206 139 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" fill="#F27BA8"></path>
        <path d="M212 136 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" fill="#B3A6FF"></path>
        <path d="M218 139 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0 Z" fill="#4FD1C5"></path>
      </svg>
      {figure('draw', STANDING)}
    </>
  );
}
