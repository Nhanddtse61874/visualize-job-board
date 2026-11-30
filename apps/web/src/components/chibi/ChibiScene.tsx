import type { ReactNode } from 'react';
import { usePrefersReducedMotion } from '../../lib/reduced-motion';
import { Chibi } from './Chibi';
import { ROLES, type ChibiRole } from './chibi-parts';
import {
  BreakdownScene,
  CodeScene,
  DesignScene,
  GradeScene,
  MotionContext,
  PlanScene,
  SortScene,
  TestScene,
  WriteScene,
  type SceneProps,
} from './scenes';

export type SceneActivity = 'code' | 'plan' | 'write' | 'test' | 'grade' | 'sort' | 'breakdown' | 'design';

/** Who does each activity unless told otherwise (design/prototype/Effects.dc.html). */
export const SCENE_ROLE: Record<SceneActivity, ChibiRole> = {
  code: 'dev',
  plan: 'planner',
  write: 'scribe',
  test: 'qa',
  grade: 'supervisor',
  sort: 'assistant',
  breakdown: 'lead',
  design: 'design',
};

const DOING: Record<SceneActivity, string> = {
  code: 'đang code',
  plan: 'đang vẽ kế hoạch lên bảng',
  write: 'đang ghi chép',
  test: 'đang chạy test',
  grade: 'đang chấm grade',
  sort: 'đang phân loại file inbox',
  breakdown: 'đang rã task',
  design: 'đang thiết kế giải pháp',
};

const SCENES: Record<SceneActivity, (props: SceneProps) => ReactNode> = {
  code: CodeScene,
  plan: PlanScene,
  write: WriteScene,
  test: TestScene,
  grade: GradeScene,
  sort: SortScene,
  breakdown: BreakdownScene,
  design: DesignScene,
};

export interface ChibiSceneProps {
  activity: SceneActivity;
  role?: ChibiRole;
  /** Heavy lids, dark circles and a coffee after a long run (spec/SPEC-chibi-theme.md). */
  tired?: boolean;
  /** How long the run has been going, e.g. "1 giờ 42 phút"; shown when tired. */
  elapsed?: string;
  /** Width in pixels; the height follows the 240×160 scene. */
  width?: number;
}

/** A character acting out what it is doing (design/prototype/ChibiScene.dc.html). */
export function ChibiScene({ activity, role, tired = false, elapsed = '', width = 240 }: ChibiSceneProps) {
  const reduced = usePrefersReducedMotion();
  const who = role ?? SCENE_ROLE[activity];
  const size = Math.round(width * 0.4);
  const Scene = SCENES[activity];
  const label = `${ROLES[who].name} ${DOING[activity]}${tired ? `, đã làm ${elapsed}, có vẻ mệt` : ''}`;
  return (
    <div
      role="img"
      aria-label={label}
      style={{ position: 'relative', width, height: Math.round((width * 160) / 240), flexShrink: 0 }}
    >
      <MotionContext.Provider value={!reduced}>
        <Scene
          figure={(pose, box) => (
            <div style={box}>
              <Chibi role={who} mood="working" pose={pose} tired={tired} size={size} decorative />
            </div>
          )}
          tired={tired}
          elapsed={elapsed}
        />
      </MotionContext.Provider>
    </div>
  );
}
