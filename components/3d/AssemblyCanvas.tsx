'use client';
import { useState } from 'react';
import PCScene from './PCScene';
import type { Build } from '@/lib/store';

/** Read-only 3D view used on saved-build pages: powered on, click a part to highlight it. */
export function AssemblyCanvas({ components }: { components?: Build['components'] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isExploded, setIsExploded] = useState(false);
  return (
    <div className="relative h-full w-full">
      <PCScene components={components} effects={false} powerOn selectedId={selectedId} onSelectPart={setSelectedId} isExploded={isExploded} />
      <button className="absolute right-3 top-3 z-10 rounded bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground" onClick={() => setIsExploded(!isExploded)}>
        {isExploded ? 'Collapse' : 'Exploded'} view
      </button>
    </div>
  );
}
