import * as XLSX from 'xlsx';

/**
 * Single source of truth for Design Masters Excel Templates & Exports
 * Ensures toolbar "Download Sample Template" and Import Modal "Download Template (.xlsx)"
 * always produce the exact same format and column order.
 */

export function downloadFgTemplateExcel() {
  const headers = [
    'Part Number / Item Name *',
    'Revision',
    'Classification *',
    'Description',
    'Make / Brand',
    'Category',
    'UOM',
    'HSN Code'
  ];

  const sampleRows = [
    headers,
    [
      'RRO420-01-02-00-01',
      'Rev 1.0',
      'COMPONENT',
      'Hardened precision flyer shaft for winding unit',
      'In-House / Machine House',
      'Flyer Components',
      'Nos',
      '8479'
    ],
    [
      'RRO420-01-02-00-00',
      'Rev 1.0',
      'SUB_ASSEMBLY',
      'Complete flyer spindle sub-assembly with bearings',
      'In-House / Machine House',
      'Spindle Assemblies',
      'Nos',
      '8479'
    ],
    [
      'RRO420-01-00-00-00',
      'Rev 1.0',
      'ASSEMBLY',
      'Main high-speed coil winding head complete assembly',
      'Machine House',
      'Winding Heads',
      'Nos',
      '8479'
    ]
  ];

  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 12 },
    { wch: 18 },
    { wch: 45 },
    { wch: 25 },
    { wch: 24 },
    { wch: 10 },
    { wch: 12 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'FG_Items_Template');
  XLSX.writeFile(wb, 'MH_FG_Items_Template.xlsx');
}

export function exportFgItemsExcel(items: any[]) {
  const exportData = items.map((it: any, idx: number) => ({
    '#': idx + 1,
    'Part Number / Item Name': it.name || '',
    Revision: it.revision || 'Rev 1.0',
    Classification: it.classification || 'COMPONENT',
    Description: it.description || '',
    'Make / Brand': it.make || '',
    Category: it.categoryName || it.categoryCode || '',
    UOM: it.uom || 'Nos',
    'HSN Code': it.hsnCode || '',
    Status: it.isActive ? 'Active' : 'Deactivated'
  }));

  const ws = XLSX.utils.json_to_sheet(exportData);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 12 },
    { wch: 16 },
    { wch: 42 },
    { wch: 24 },
    { wch: 24 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'FG_Items');
  XLSX.writeFile(wb, `MH_FG_Items_${new Date().toISOString().split('T')[0]}.xlsx`);
}

export function downloadRmBoTemplateExcel() {
  const headers = [
    'Part Number / Item Name *',
    'Revision',
    'Description',
    'Make / Brand',
    'Category',
    'UOM',
    'HSN Code',
    'Standard Rate (INR)'
  ];

  const sampleRows = [
    headers,
    [
      'EN8 Bright Round Bar 40mm',
      'Rev 1.0',
      'High carbon steel shafting material for winding arbor',
      'Tata Steel',
      'Raw Material - Steel',
      'Kg',
      '7228',
      85
    ],
    [
      'Deep Groove Ball Bearing 6205-2RS',
      'Rev 1.0',
      'Sealed radial bearing for high-speed flyer guide',
      'SKF',
      'Bought Out - Bearings',
      'Nos',
      '8482',
      340
    ],
    [
      'Pneumatic Cylinder DNC-40-100-PPV-A',
      'Rev 1.0',
      'Standard double acting pneumatic wire clamp actuator',
      'Festo',
      'Bought Out - Pneumatics',
      'Nos',
      '8412',
      4250
    ]
  ];

  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 35 },
    { wch: 12 },
    { wch: 45 },
    { wch: 20 },
    { wch: 26 },
    { wch: 10 },
    { wch: 12 },
    { wch: 20 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'RM_BO_Items_Template');
  XLSX.writeFile(wb, 'MH_RM_BO_Items_Template.xlsx');
}

export function exportRmBoItemsExcel(items: any[]) {
  const exportData = items.map((it: any, idx: number) => ({
    '#': idx + 1,
    'Part Number / Item Name': it.name || '',
    Revision: it.revision || 'Rev 1.0',
    Description: it.description || '',
    'Make / Brand': it.make || '',
    Category: it.categoryName || it.categoryCode || '',
    UOM: it.uom || 'Nos',
    'HSN Code': it.hsnCode || '',
    'Standard Rate (INR)': it.standardRateINR || 0,
    Status: it.isActive ? 'Active' : 'Deactivated'
  }));

  const ws = XLSX.utils.json_to_sheet(exportData);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 34 },
    { wch: 12 },
    { wch: 42 },
    { wch: 20 },
    { wch: 24 },
    { wch: 10 },
    { wch: 12 },
    { wch: 18 },
    { wch: 14 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'RM_BO_Items');
  XLSX.writeFile(wb, `MH_RM_BO_Items_${new Date().toISOString().split('T')[0]}.xlsx`);
}
