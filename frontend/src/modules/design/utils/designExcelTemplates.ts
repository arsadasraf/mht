import * as XLSX from 'xlsx';
import { exportMhExcelWorkbook } from '../../../utils/mhExcelExport';

/**
 * Hardcoded Design & Drawing Component Categories
 */
export const DESIGN_COMPONENT_CATEGORIES = [
  'Fabrication & Laser cuts Parts',
  'Bought Out Parts',
  'Machining Parts'
] as const;

export type DesignComponentCategory = (typeof DESIGN_COMPONENT_CATEGORIES)[number];

/**
 * Single source of truth for Design & Drawing Components Excel Templates & Exports
 */
export function downloadFgTemplateExcel() {
  const headers = [
    'Part Number / Item Name *',
    'Revision',
    'Classification *',
    'Description',
    'Make / Brand',
    'Category *',
    'Belongs To',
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
      'Machining Parts',
      'MHT-2100, MHT-3500',
      'Nos',
      '8479'
    ],
    [
      'RRO420-01-02-00-00',
      'Rev 1.0',
      'SUB_ASSEMBLY',
      'Heavy-duty laser cut welded main frame',
      'In-House / Machine House',
      'Fabrication & Laser cuts Parts',
      'MHT-2100',
      'Nos',
      '8479'
    ],
    [
      'SKF-6205-2RS',
      'Rev 1.0',
      'COMPONENT',
      'Deep Groove Ball Bearing 6205-2RS',
      'SKF',
      'Bought Out Parts',
      'MHT-2100, Common Spares',
      'Nos',
      '8482'
    ]
  ];

  const ws = XLSX.utils.aoa_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 12 },
    { wch: 18 },
    { wch: 45 },
    { wch: 25 },
    { wch: 30 },
    { wch: 28 },
    { wch: 10 },
    { wch: 12 }
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Design_Components_Template');
  XLSX.writeFile(wb, 'MH_Design_Drawing_Components_Template.xlsx');
}

export function exportFgItemsExcel(items: any[]) {
  exportMhExcelWorkbook({
    filePrefix: 'MH_Design_Components',
    sheets: [
      {
        name: 'Design Components',
        title: 'Design & Drawing Components Master',
        headers: [
          '#',
          'Part Number / Drawing',
          'Revision',
          'Classification',
          'Description',
          'Make / Brand',
          'Category',
          'Belongs To',
          'UOM',
          'HSN Code',
          'Status'
        ],
        rows: items.map((it: any, idx: number) => [
          idx + 1,
          it.name || '',
          it.revision || 'Rev 1.0',
          it.classification || 'COMPONENT',
          it.description || '',
          it.make || '',
          it.categoryName || it.categoryCode || '',
          Array.isArray(it.belongsTo) ? it.belongsTo.join(', ') : '',
          it.uom || 'Nos',
          it.hsnCode || '',
          it.isActive ? 'Active' : 'Deactivated'
        ])
      }
    ]
  });
}
