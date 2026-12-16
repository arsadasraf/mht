'use client';

import { usePathname } from 'next/navigation';

export type DesignDiscipline = 'MECHANICAL' | 'ELECTRICAL' | 'AUTOMATION';

export interface DesignDisciplineInfo {
  discipline: DesignDiscipline;
  label: string;
  shortLabel: string;
  routeBase: '/design' | '/electrical-design' | '/automation-design';
  apiBase: '/design' | '/electrical-design' | '/automation-design';
  departmentModule: 'automation-design' | 'electrical-design' | 'automation-design';
  governanceModuleKey: 'design' | 'electrical-design' | 'automation-design';
  teamDepartment: 'MECHANICAL_DESIGN' | 'ELECTRICAL_DESIGN' | 'AUTOMATION_DESIGN';
}

export const DESIGN_DISCIPLINE_MAP: Record<DesignDiscipline, DesignDisciplineInfo> = {
  MECHANICAL: {
    discipline: 'MECHANICAL',
    label: 'Mechanical Design',
    shortLabel: 'Mech',
    routeBase: '/design',
    apiBase: '/design',
    departmentModule: 'automation-design',
    governanceModuleKey: 'design',
    teamDepartment: 'MECHANICAL_DESIGN'
  },
  ELECTRICAL: {
    discipline: 'ELECTRICAL',
    label: 'Electrical Design',
    shortLabel: 'Elec',
    routeBase: '/electrical-design',
    apiBase: '/electrical-design',
    departmentModule: 'electrical-design',
    governanceModuleKey: 'electrical-design',
    teamDepartment: 'ELECTRICAL_DESIGN'
  },
  AUTOMATION: {
    discipline: 'AUTOMATION',
    label: 'Automation Design',
    shortLabel: 'Auto',
    routeBase: '/automation-design',
    apiBase: '/automation-design',
    departmentModule: 'automation-design',
    governanceModuleKey: 'automation-design',
    teamDepartment: 'AUTOMATION_DESIGN'
  }
};

export const resolveDesignDisciplineFromPath = (pathname?: string | null): DesignDiscipline => {
  const p = String(pathname || '').toLowerCase();
  if (p.startsWith('/electrical-design')) return 'ELECTRICAL';
  if (p.startsWith('/automation-design')) return 'AUTOMATION';
  return 'MECHANICAL';
};

export const getActiveDesignApiBase = (explicitDiscipline?: DesignDiscipline): string => {
  if (explicitDiscipline && DESIGN_DISCIPLINE_MAP[explicitDiscipline]) {
    return DESIGN_DISCIPLINE_MAP[explicitDiscipline].apiBase;
  }
  if (typeof window !== 'undefined') {
    const disc = resolveDesignDisciplineFromPath(window.location.pathname);
    return DESIGN_DISCIPLINE_MAP[disc].apiBase;
  }
  return '/design';
};

export const useDesignDiscipline = (override?: DesignDiscipline): DesignDisciplineInfo => {
  const pathname = usePathname();
  const disc = override || resolveDesignDisciplineFromPath(pathname);
  return DESIGN_DISCIPLINE_MAP[disc];
};
