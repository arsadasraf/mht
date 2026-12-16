/**
 * Shared Discipline Resolution Helper for Mechanical, Electrical & Automation Design
 */

export const DESIGN_DISCIPLINES = ['MECHANICAL', 'ELECTRICAL', 'AUTOMATION'];

export const DISCIPLINE_META = {
  MECHANICAL: {
    code: 'MECHANICAL',
    shortCode: 'M',
    label: 'Mechanical Design',
    shortLabel: 'Mech',
    departmentModule: 'automation-design',
    teamDepartment: 'AUTOMATION_DESIGN',
    configKey: 'GLOBAL_AUTOMATION_MASTER_CONFIG'
  },
  ELECTRICAL: {
    code: 'ELECTRICAL',
    shortCode: 'E',
    label: 'Electrical Design',
    shortLabel: 'Elec',
    departmentModule: 'electrical-design',
    teamDepartment: 'ELECTRICAL_DESIGN',
    configKey: 'ELECTRICAL_DESIGN_MASTER_CONFIG'
  },
  AUTOMATION: {
    code: 'AUTOMATION',
    shortCode: 'A',
    label: 'Automation Design',
    shortLabel: 'Auto',
    departmentModule: 'automation-design',
    teamDepartment: 'AUTOMATION_DESIGN',
    configKey: 'AUTOMATION_DESIGN_MASTER_CONFIG'
  }
};

export const normalizeDesignDiscipline = (raw) => {
  const clean = String(raw || '').trim().toUpperCase().replace(/[-\s]+/g, '_');
  if (clean === 'ELECTRICAL' || clean === 'ELECTRICAL_DESIGN' || clean === 'E') return 'ELECTRICAL';
  if (clean === 'AUTOMATION' || clean === 'AUTOMATION_DESIGN' || clean === 'A') return 'AUTOMATION';
  return 'MECHANICAL';
};

export const resolveRequestDiscipline = (req) => {
  if (req?.designDiscipline) return normalizeDesignDiscipline(req.designDiscipline);
  if (req?.query?.discipline) return normalizeDesignDiscipline(req.query.discipline);
  if (req?.body?.discipline) return normalizeDesignDiscipline(req.body.discipline);
  return 'MECHANICAL';
};

export const getDisciplineMeta = (discipline) => {
  const norm = normalizeDesignDiscipline(discipline);
  return DISCIPLINE_META[norm] || DISCIPLINE_META.MECHANICAL;
};

export const injectDesignDiscipline = (discipline) => (req, _res, next) => {
  req.designDiscipline = normalizeDesignDiscipline(discipline);
  next();
};
