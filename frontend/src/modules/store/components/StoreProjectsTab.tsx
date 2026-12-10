'use client';

import React from 'react';
import DepartmentStageProjectsTab, {
  DeptProjectsSubTab
} from '../../../components/ui/DepartmentStageProjectsTab';

export default function StoreProjectsTab({
  initialSubTab
}: {
  initialSubTab?: DeptProjectsSubTab;
} = {}) {
  return (
    <DepartmentStageProjectsTab
      departmentModule="store"
      departmentLabel="Store"
      basePath="/store/projects"
      initialSubTab={initialSubTab}
    />
  );
}
