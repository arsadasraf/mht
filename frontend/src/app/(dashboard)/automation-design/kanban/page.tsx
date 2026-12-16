'use client';

import React, { Suspense } from 'react';
import DesignKanbanTab from '../../../../modules/automation-design/components/DesignKanbanTab';

export default function DesignKanbanPage() {
  return (
    <Suspense fallback={null}>
      <DesignKanbanTab />
    </Suspense>
  );
}

