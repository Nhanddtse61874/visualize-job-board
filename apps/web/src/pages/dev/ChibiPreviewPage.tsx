import { Chibi } from '../../components/chibi/Chibi';
import { ChibiScene, type SceneActivity } from '../../components/chibi/ChibiScene';
import type { ChibiMood, ChibiRole } from '../../components/chibi/chibi-parts';

const ROLES: ChibiRole[] = ['supervisor', 'scribe', 'planner', 'assistant', 'lead', 'design', 'dev', 'qa'];
const MOODS: ChibiMood[] = ['idle', 'working', 'waiting', 'error', 'done', 'sleep'];
const ACTIVITIES: SceneActivity[] = ['code', 'plan', 'write', 'grade', 'sort', 'breakdown', 'design', 'test'];

/**
 * Development only (`npm run dev`, /dev/chibi): every character in every mood and every scene, to
 * compare with Cast.dc.html and Effects.dc.html. Not part of the built app.
 */
export function ChibiPreviewPage() {
  return (
    <main style={{ padding: 24, background: '#F4F0FC', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {ROLES.map((role) => (
        <div key={role} style={{ display: 'flex', gap: 8 }}>
          {MOODS.map((mood) => (
            <Chibi key={mood} role={role} mood={mood} size={90} />
          ))}
        </div>
      ))}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <ChibiScene activity="code" tired elapsed="1 giờ 42 phút" />
        {ACTIVITIES.map((activity) => (
          <ChibiScene key={activity} activity={activity} />
        ))}
      </div>
    </main>
  );
}
