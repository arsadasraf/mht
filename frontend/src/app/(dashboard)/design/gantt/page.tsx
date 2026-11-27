'use client';

import React, { Suspense } from 'react';
import DesignGanttTab from '../../../../modules/design/components/DesignGanttTab';

export default function DesignGanttPage() {
  return (
    <Suspense fallback={null}>
      <DesignGanttTab />
    </Suspense>
  );
}

