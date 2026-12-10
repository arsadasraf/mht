'use client';

import React from 'react';
import DepartmentStageProjectsTab, {
  DeptProjectsSubTab
} from '../../../components/ui/DepartmentStageProjectsTab';

export default function QualityProjectsTab({
  initialSubTab
}: {
  initialSubTab?: DeptProjectsSubTab;
} = {}) {
  return (
    <DepartmentStageProjectsTab
      departmentModule="quality"
      departmentLabel="Quality"
      basePath="/quality/projects"
      initialSubTab={initialSubTab}
    />
  );
}
