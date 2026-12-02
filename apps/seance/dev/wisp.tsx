// Wisp's character sheet: every mood, live and animated. Dev only (npm run dev, /dev/wisp.html).
import '@fontsource/outfit/600.css';
import { createRoot } from 'react-dom/client';
import { Ghost, type GhostMood } from '../src/guide/Ghost.js';
import '../src/index.css';

const MOODS: GhostMood[] = [
  'idle',
  'wave',
  'happy',
  'thinking',
  'speaking',
  'alert',
  'sleepy',
  'love',
];

const root = document.getElementById('root');
if (root !== null) {
  createRoot(root).render(
    <div style={{ padding: 48, display: 'grid', gap: 40, overflow: 'auto', height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'end', gap: 48 }}>
        <Ghost mood="idle" size={260} wand />
        <Ghost mood="wave" size={160} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'end' }}>
        {MOODS.map((mood) => (
          <figure key={mood} style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
            <Ghost mood={mood} size={120} />
            <figcaption style={{ color: 'var(--ash)' }}>{mood}</figcaption>
          </figure>
        ))}
      </div>
    </div>,
  );
}
