'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as XLSX from 'xlsx';
import FgBulkImportModal from './FgBulkImportModal';
import FgBomEditorPanel, { BomLineItem } from './FgBomEditorPanel';
import FgEcnHistoryTab from './FgEcnHistoryTab';
import { smartMatch } from '../../../utils/smartSearch';
import {
  DESIGN_SERIES_OPTIONS,
  downloadFgTemplateExcel,
  exportFgItemsExcel
} from '../utils/designExcelTemplates';
import { useDesignDiscipline } from '../context/DesignDisciplineContext';
import { exportMhExcelWorkbook } from '../../../utils/mhExcelExport';
import {
  buildMhPdfFooterHtml,
  buildMhPdfHeaderHtml,
  escapePdfHtml,
  normalizeCompanyPdfProfile,
  printMhHtmlDocument
} from '../../../utils/mhPdfEngine';
import { useGetCrmMastersQuery } from '../../crm/api/crmApi';
import {
  Layers,
  Package,
  Boxes,
  Tag,
  Settings,
  Users,
  Search,
  Plus,
  ShieldCheck,
  UserCheck,
  Phone,
  Mail,
  MapPin,
  Clock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Lock,
  Save,
  RotateCcw,
  Edit2,
  Trash2,
  ChevronDown,
  X,
  Filter,
  Check,
  Eye,
  Image as ImageIcon,
  FileText,
  Download,
  ExternalLink,
  Upload,
  ZoomIn,
  GitBranch,
  Copy,
  Info,
  ChevronRight,
  FileSpreadsheet,
  ArrowUp,
  Workflow,
  UserPlus,
  UserMinus,
  XCircle
} from 'lucide-react';
import {
  useGetDesignMastersQuery,
  useGetDesignTeamUsersQuery,
  useUpdateDesignTeamMembershipMutation,
  useGetDesignCategoriesQuery,
  useCreateDesignCategoryMutation,
  useUpdateDesignCategoryMutation,
  useDeleteDesignCategoryMutation,
  useGetDesignComponentCategoriesQuery,
  useUpdateDesignMasterConfigMutation,
  useGetFgItemsQuery,
  useGetFgCatalogQuery,
  useCreateFgItemMutation,
  useUpdateFgItemMutation,
  useCreateFgRevisionMutation,
  useDeleteFgItemMutation,
  useLazyGetFgWhereUsedQuery,
  useUploadDirectToS3Mutation
} from '../api/designApi';
import {
  useGetSubStageMastersQuery,
  useCreateSubStageMasterMutation,
  useUpdateSubStageMasterMutation,
  useDeleteSubStageMasterMutation
} from '../../project-setup/api/projectApi';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import ModuleGovernanceSettings, { GovernanceSubTab } from '../../../components/ui/ModuleGovernanceSettings';
import SmartSelect from '../../../components/ui/SmartSelect';
import TablePagination from '../../../components/ui/TablePagination';
import DesignTeamSubTab from './DesignTeamSubTab';
import DesignComponentCategorySubTab from './DesignComponentCategorySubTab';

export type DesignMasterSubTab = 'fg' | 'belongs-to' | 'categories' | 'sub-stages' | 'prefix-policy' | 'settings' | 'team';

interface DesignMastersTabProps {
  initialSubTab?: DesignMasterSubTab;
  settingsSubTab?: GovernanceSubTab;
}

export default function DesignMastersTab({
  initialSubTab = 'fg',
  settingsSubTab = 'prefix'
}: DesignMastersTabProps) {
  const pathname = usePathname();

  const resolvedSettingsSubTab: GovernanceSubTab =
    settingsSubTab ||
    (pathname?.endsWith('/approval')
      ? 'approval'
      : pathname?.endsWith('/time-policy')
        ? 'time-policy'
        : 'prefix');

  // Determine active sub-tab from URL pathname or initial prop
  const { discipline, label: disciplineLabel, routeBase, departmentModule, governanceModuleKey } = useDesignDiscipline();

  const currentSubTab: DesignMasterSubTab = useMemo(() => {
    if (pathname?.includes('/masters/team')) return 'team';
    if (pathname?.includes('/masters/settings') || pathname?.includes('/masters/prefix-policy')) return 'settings';
    if (pathname?.includes('/masters/sub-stages')) return 'sub-stages';
    if (pathname?.includes('/masters/categories') || pathname?.includes('/masters/category')) {
      return 'categories';
    }
    if (pathname?.includes('/masters/belongs-to')) {
      return 'belongs-to';
    }
    if (pathname?.includes('/masters/fg')) return 'fg';
    return initialSubTab;
  }, [pathname, initialSubTab]);

  const [searchTerm, setSearchTerm] = useState('');
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // FG Modal & Preview State (declared above queries so RM items lazy-load only when needed)
  const [fgModal, setFgModal] = useState<{
    isOpen: boolean;
    mode: 'CREATE' | 'EDIT' | 'REVISION';
    item?: any;
  } | null>(null);
  const [previewFgItem, setPreviewFgItem] = useState<any | null>(null);
  const [isFgBulkImportOpen, setIsFgBulkImportOpen] = useState(false);
  const [deepLinkPreviewCode, setDeepLinkPreviewCode] = useState<string>('');
  const handledDeepLinkRef = useRef<string>('');

  // Detect ?preview=<itemCode> deep link (e.g. from Work Order Preview -> Attached Drawings)
  useEffect(() => {
    if (typeof window === 'undefined' || currentSubTab !== 'fg') return;
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('preview') || '').trim();
    if (code && handledDeepLinkRef.current !== code) {
      setDeepLinkPreviewCode(code);
    }
  }, [pathname, currentSubTab]);

  // 1. Fetch Design & Drawing Components from fg_item_masters API (Server-Side Pagination, Default 50/page)
  const rmItems: any[] = [];
  const [fgSearch, setFgSearch] = useState('');
  const [debouncedFgSearch, setDebouncedFgSearch] = useState('');
  const [fgPage, setFgPage] = useState(1);
  const [fgPageSize, setFgPageSize] = useState(50);
  const [fgClassificationFilter, setFgClassificationFilter] = useState<'ALL' | 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY'>('ALL');
  const [fgSeriesFilter, setFgSeriesFilter] = useState<string>('ALL');

  // FG Column-Based Excel Filter States
  const [fgExcelFilters, setFgExcelFilters] = useState<{
    classification: string[] | null;
    name: string[] | null;
    revision: string[] | null;
    make: string[] | null;
    category: string[] | null;
    series: string[] | null;
    uom: string[] | null;
    hsnCode: string[] | null;
    status: string[] | null;
  }>({
    classification: null,
    name: null,
    revision: null,
    make: null,
    category: null,
    series: null,
    uom: null,
    hsnCode: null,
    status: null
  });

  // FG Table Sorting
  const [fgSortField, setFgSortField] = useState<string>('name');
  const [fgSortDirection, setFgSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleFgSortChange = (field: string, direction: 'asc' | 'desc') => {
    setFgSortField(field);
    setFgSortDirection(direction);
    setFgPage(1);
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedFgSearch(fgSearch.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [fgSearch]);

  const effectiveClassificationParam = useMemo(() => {
    if (fgExcelFilters.classification && fgExcelFilters.classification.length > 0) {
      return fgExcelFilters.classification.join(',');
    }
    if (fgClassificationFilter !== 'ALL') {
      return fgClassificationFilter;
    }
    return undefined;
  }, [fgExcelFilters.classification, fgClassificationFilter]);

  const effectiveSeriesParam = useMemo(() => {
    if (fgExcelFilters.series && fgExcelFilters.series.length > 0) {
      return fgExcelFilters.series.join(',');
    }
    if (fgSeriesFilter !== 'ALL') {
      return fgSeriesFilter;
    }
    return undefined;
  }, [fgExcelFilters.series, fgSeriesFilter]);

  useEffect(() => {
    setFgPage(1);
  }, [debouncedFgSearch, fgPageSize, effectiveClassificationParam, effectiveSeriesParam]);

  const {
    data: fgData,
    isLoading: isFgLoading,
    isFetching: isFgFetching,
    refetch: refetchFg
  } = useGetFgItemsQuery(
    {
      page: fgPage,
      limit: fgPageSize,
      sortField: fgSortField,
      sortDirection: fgSortDirection,
      discipline,
      ...(debouncedFgSearch ? { search: debouncedFgSearch } : {}),
      ...(effectiveClassificationParam ? { classification: effectiveClassificationParam } : {}),
      ...(effectiveSeriesParam ? { series: effectiveSeriesParam } : {})
    },
    { skip: currentSubTab !== 'fg' }
  );

  const fgItems = fgData?.items || [];
  const fgTotalCount = fgData?.total ?? fgItems.length;
  const fgSeriesCounts: Record<string, number> = useMemo(() => {
    if (fgData?.seriesCounts) return fgData.seriesCounts;
    const fallback: Record<string, number> = { ALL: fgTotalCount };
    DESIGN_SERIES_OPTIONS.forEach((opt) => {
      fallback[opt] = fgItems.filter((it: any) =>
        Array.isArray(it.series) ? it.series.includes(opt) : false
      ).length;
    });
    return fallback;
  }, [fgData?.seriesCounts, fgItems, fgTotalCount]);
  const distinctFgSeries = useMemo(
    () =>
      DESIGN_SERIES_OPTIONS.map((opt) => ({
        value: opt,
        count: fgSeriesCounts[opt] || 0
      })),
    [fgSeriesCounts]
  );

  // On-demand lightweight full catalog (all Components, Sub-Assemblies & Assemblies) for BOM Editor, Preview Explosion, Bulk Import & Deep-Link Preview
  const needsFullFgCatalog = Boolean(fgModal || previewFgItem || isFgBulkImportOpen || deepLinkPreviewCode);
  const {
    data: fgCatalogData,
    isLoading: isFgCatalogLoading,
    isFetching: isFgCatalogFetching
  } = useGetFgCatalogQuery(
    { discipline },
    { skip: !needsFullFgCatalog }
  );
  const catalogFgItems = useMemo(
    () => (fgCatalogData?.items && fgCatalogData.items.length > 0 ? fgCatalogData.items : fgItems),
    [fgCatalogData, fgItems]
  );

  const [createFgItem, { isLoading: isCreatingFg }] = useCreateFgItemMutation();
  const [updateFgItem, { isLoading: isUpdatingFg }] = useUpdateFgItemMutation();
  const [createFgRevision, { isLoading: isCreatingFgRevision }] = useCreateFgRevisionMutation();
  const [deleteFgItem] = useDeleteFgItemMutation();

  const [activeFgPreviewTab, setActiveFgPreviewTab] = useState<'details' | 'bom' | 'ecn'>('details');
  const [fgEcnForm, setFgEcnForm] = useState({
    changeCategory: 'BOM_UPDATE',
    impactScope: 'INTERCHANGEABLE',
    revisionChangeNotes: ''
  });
  const [showBomCostingSection, setShowBomCostingSection] = useState(false);
  const [fgCostingMode, setFgCostingMode] = useState<'L2' | 'EXPLODED_COMPONENTS'>('L2');
  const [fgBomViewMode, setFgBomViewMode] = useState<'consolidated' | 'tree'>('consolidated');
  const [fgBomSearch, setFgBomSearch] = useState('');
  const [fgBomCategoryFilter, setFgBomCategoryFilter] = useState<'ALL' | 'COMPONENT' | 'SUB_ASSEMBLY'>('ALL');
  const [fgBomPricingFilter, setFgBomPricingFilter] = useState<'ALL' | 'PRICED' | 'MISSING'>('ALL');
  const [expandedTreeNodes, setExpandedTreeNodes] = useState<Record<string, boolean>>({});
  const [quickRateModal, setQuickRateModal] = useState<{
    isOpen: boolean;
    item?: any;
    name: string;
    uom: string;
    rate: number;
  } | null>(null);

  // FG Form State
  const [fgForm, setFgForm] = useState({
    name: '',
    classification: 'COMPONENT' as 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY',
    categoryCode: '',
    categoryName: '',
    series: [] as string[],
    revision: 'Rev 1.0',
    description: '',
    make: '',
    uom: 'NOS',
    hsnCode: '8479',
    photos: [] as string[],
    photoUrl: '',
    pdfUrl: '',
    pdfName: '',
    bomItems: [] as Array<{
      itemType: 'RM-BO' | 'FG';
      itemId?: string;
      itemName: string;
      quantity: number;
      uom: string;
      description?: string;
    }>
  });

  // Local Media Upload States for FG
  const [fgSelectedPhotoFiles, setFgSelectedPhotoFiles] = useState<File[]>([]);
  const [fgPhotoPreviews, setFgPhotoPreviews] = useState<string[]>([]);
  const [fgSelectedPdfFile, setFgSelectedPdfFile] = useState<File | null>(null);
  const [fgPdfPreviewName, setFgPdfPreviewName] = useState<string>('');
  const [fgFormError, setFgFormError] = useState('');
  const [isUploadingFgMedia, setIsUploadingFgMedia] = useState(false);

  const [uploadDirectToS3] = useUploadDirectToS3Mutation();
  const [fetchFgWhereUsed, { data: fgWhereUsedData, isFetching: isFgWhereUsedFetching }] = useLazyGetFgWhereUsedQuery();

  useEffect(() => {
    if (previewFgItem?.id) {
      fetchFgWhereUsed(previewFgItem.id);
    }
  }, [previewFgItem?.id, fetchFgWhereUsed]);

  // Fullscreen Photo Viewer Modal State
  const [photoViewerModal, setPhotoViewerModal] = useState<{
    isOpen: boolean;
    url: string;
    title: string;
  } | null>(null);

  // 2. Fetch Design Master Items for Finished Goods (FG)
  const { data: mastersData, isLoading: isMastersLoading, refetch: refetchMasters } = useGetDesignMastersQuery(
    { itemType: 'FG' },
    { skip: currentSubTab !== 'fg' }
  );

  // 3. Fetch Belongs To Masters (loaded on Belongs To tab or when Component modal opens)
  const {
    data: categoriesData,
    isLoading: isCategoriesLoading,
    refetch: refetchCategories
  } = useGetDesignCategoriesQuery(
    currentSubTab === 'belongs-to' ? { includeInactive: true } : undefined,
    {
      skip: currentSubTab !== 'belongs-to' && !fgModal?.isOpen
    }
  );

  const {
    data: componentCategoriesData
  } = useGetDesignComponentCategoriesQuery(
    { includeInactive: true },
    { skip: currentSubTab !== 'categories' && currentSubTab !== 'fg' && !fgModal?.isOpen }
  );
  const componentCategories = useMemo(
    () => componentCategoriesData?.categories || [],
    [componentCategoriesData]
  );
  const activeComponentCategories = useMemo(
    () => componentCategories.filter((c: any) => c.isActive !== false),
    [componentCategories]
  );

  const [createCategory, { isLoading: isCreatingCategory }] = useCreateDesignCategoryMutation();
  const [updateCategory, { isLoading: isUpdatingCategory }] = useUpdateDesignCategoryMutation();
  const [deleteCategory] = useDeleteDesignCategoryMutation();

  // Dedicated Category In-Line Search Bar State
  const [categorySearch, setCategorySearch] = useState('');

  // Category Column-Based Excel Filter States
  const [categoryExcelFilters, setCategoryExcelFilters] = useState<{
    name: string[] | null;
    status: string[] | null;
  }>({
    name: null,
    status: null
  });

  // Category Table Sorting
  const [categorySortField, setCategorySortField] = useState<string>('name');
  const [categorySortDirection, setCategorySortDirection] = useState<'asc' | 'desc'>('asc');

  const handleCategorySortChange = (field: string, direction: 'asc' | 'desc') => {
    setCategorySortField(field);
    setCategorySortDirection(direction);
  };

  // Category Creation & Edit Modal State
  const [categoryModal, setCategoryModal] = useState<{
    isOpen: boolean;
    mode: 'CREATE' | 'EDIT';
    item?: any;
  } | null>(null);

  // Category Preview Dossier Modal State
  const [previewCategory, setPreviewCategory] = useState<any | null>(null);

  // Category Form State (Simplified: Name + Description only)
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    description: '',
    isActive: true
  });
  const [categoryFormError, setCategoryFormError] = useState('');

  // 3b. Fetch Project Sub-Stage Masters (Conditionally loaded for 'sub-stages' sub-tab)
  const {
    data: subStagesData,
    isLoading: isSubStagesLoading,
    refetch: refetchSubStages
  } = useGetSubStageMastersQuery(
    currentSubTab === 'sub-stages'
      ? { departmentModule: 'automation-design' }
      : undefined,
    { skip: currentSubTab !== 'sub-stages' }
  );

  const [createSubStage, { isLoading: isCreatingSubStage }] = useCreateSubStageMasterMutation();
  const [updateSubStage, { isLoading: isUpdatingSubStage }] = useUpdateSubStageMasterMutation();
  const [deleteSubStage] = useDeleteSubStageMasterMutation();

  // Dedicated Sub-Stage In-Line Search Bar State
  const [subStageSearch, setSubStageSearch] = useState('');

  // Sub-Stage Column-Based Excel Filter States
  const [subStageExcelFilters, setSubStageExcelFilters] = useState<{
    name: string[] | null;
    status: string[] | null;
  }>({
    name: null,
    status: null
  });

  // Sub-Stage Table Sorting
  const [subStageSortField, setSubStageSortField] = useState<string>('name');
  const [subStageSortDirection, setSubStageSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleSubStageSortChange = (field: string, direction: 'asc' | 'desc') => {
    setSubStageSortField(field);
    setSubStageSortDirection(direction);
  };

  // Sub-Stage Creation & Edit Modal State
  const [subStageModal, setSubStageModal] = useState<{
    isOpen: boolean;
    mode: 'CREATE' | 'EDIT';
    item?: any;
  } | null>(null);

  // Sub-Stage Preview Dossier Modal State
  const [previewSubStage, setPreviewSubStage] = useState<any | null>(null);

  // Sub-Stage Form State (Simplified: Name + Description only)
  const [subStageForm, setSubStageForm] = useState({
    name: '',
    description: '',
    isActive: true
  });
  const [subStageFormError, setSubStageFormError] = useState('');

  // 4. Fetch Design Team Users conditionally
  const { data: teamData, isLoading: isTeamLoading, refetch: refetchTeamUsers } = useGetDesignTeamUsersQuery(undefined, {
    skip: currentSubTab !== 'team'
  });

  // 4b. Team Membership Mutation
  const [updateTeamMembership] = useUpdateDesignTeamMembershipMutation();
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);

  const handleToggleMembership = async (member: any) => {
    const nextInTeam = !member.isInTeam;
    setTogglingUserId(member.id);
    try {
      const res: any = await updateTeamMembership({
        userId: member.id,
        isInTeam: nextInTeam
      }).unwrap();
      showToast(
        res?.message || (nextInTeam ? `Added ${member.name} to active Design Team.` : `Removed ${member.name} from active Design Team.`),
        'success'
      );
      refetchTeamUsers();
    } catch (err: any) {
      showToast(err?.data?.message || err?.message || 'Could not update team membership right now.', 'error');
    } finally {
      setTogglingUserId(null);
    }
  };

  // 5. Policy Mutation
  const [updateDesignConfig, { isLoading: isSavingPolicy }] = useUpdateDesignMasterConfigMutation();

  const boAndFgItems = mastersData?.items || [];
  const categories = categoriesData?.categories || [];
  const subStages = subStagesData?.subStages || [];
  const teamUsers = teamData?.users || [];
  const backendPolicy = mastersData?.prefixLockPolicy;


  // Prefix & Lock Policy local edit state
  const [policyForm, setPolicyForm] = useState({
    rmPrefix: 'RM',
    boPrefix: 'BO',
    componentPrefix: 'CMP',
    subAssemblyPrefix: 'SUB',
    assemblyPrefix: 'ASM',
    bomPrefix: 'BOM',
    ecoPrefix: 'ECO',
    lockBomOnFreeze: true,
    autoSendNetDemandToPurchase: true
  });

  useEffect(() => {
    if (backendPolicy) {
      setPolicyForm({
        rmPrefix: backendPolicy.rmPrefix || 'RM',
        boPrefix: backendPolicy.boPrefix || 'BO',
        componentPrefix: backendPolicy.componentPrefix || 'CMP',
        subAssemblyPrefix: backendPolicy.subAssemblyPrefix || 'SUB',
        assemblyPrefix: backendPolicy.assemblyPrefix || 'ASM',
        bomPrefix: backendPolicy.bomPrefix || 'BOM',
        ecoPrefix: backendPolicy.ecoPrefix || 'ECO',
        lockBomOnFreeze: backendPolicy.lockBomOnFreeze !== false,
        autoSendNetDemandToPurchase: backendPolicy.autoSendNetDemandToPurchase !== false
      });
    }
  }, [backendPolicy]);

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDesignConfig({ prefixLockPolicy: policyForm }).unwrap();
      refetchMasters();
      showToast('All set! Design prefixes and automated lock policy saved.', 'success');
    } catch (err: any) {
      showToast(err?.data?.message || 'Could not save design policy right now.', 'error');
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  // Distinct FG values for Excel column filters (Classification uses full-database counts)
  const distinctFgClassifications = useMemo<DistinctValueItem[]>(() => {
    if (fgData?.classificationCounts) {
      const counts = fgData.classificationCounts;
      const list: DistinctValueItem[] = [];
      if (counts.ASSEMBLY > 0) list.push({ value: 'ASSEMBLY', count: counts.ASSEMBLY });
      if (counts.COMPONENT > 0) list.push({ value: 'COMPONENT', count: counts.COMPONENT });
      if (counts.SUB_ASSEMBLY > 0) list.push({ value: 'SUB_ASSEMBLY', count: counts.SUB_ASSEMBLY });
      return list;
    }
    const map = new Map<string, number>();
    fgItems.forEach((it: any) => {
      const val = it.classification || 'COMPONENT';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [fgData?.classificationCounts, fgItems]);

  const distinctFgNames = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    fgItems.forEach((it: any) => {
      const val = it.name?.trim() || 'N/A';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [fgItems]);

  const distinctFgRevisions = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    fgItems.forEach((it: any) => {
      const val = it.revision?.trim() || 'Rev 1.0';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [fgItems]);

  const distinctFgMakes = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    fgItems.forEach((it: any) => {
      const val = it.make?.trim() || 'Unspecified';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [fgItems]);

  const distinctFgCategories = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    fgItems.forEach((it: any) => {
      const val = it.categoryName?.trim() || it.categoryCode?.trim() || 'Unassigned';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [fgItems]);

  const distinctFgUoms = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    fgItems.forEach((it: any) => {
      const val = it.uom?.trim() || 'NOS';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [fgItems]);

  const distinctFgHsns = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    fgItems.forEach((it: any) => {
      const val = it.hsnCode?.trim() || 'N/A';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [fgItems]);

  const distinctFgStatuses = useMemo<DistinctValueItem[]>(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    fgItems.forEach((it: any) => {
      if (it.isActive) activeCount++;
      else inactiveCount++;
    });
    const result: DistinctValueItem[] = [];
    if (activeCount > 0) result.push({ value: 'Active', count: activeCount });
    if (inactiveCount > 0) result.push({ value: 'Inactive', count: inactiveCount });
    return result;
  }, [fgItems]);

  // Filtered and Sorted FG Items
  const filteredAndSortedFgItems = useMemo(() => {
    let result = [...fgItems];

    if (fgSearch.trim()) {
      const q = fgSearch.trim();
      result = result.filter((it: any) => {
        const clsLabel =
          it.classification === 'ASSEMBLY'
            ? 'ASSEMBLY Assembly'
            : it.classification === 'SUB_ASSEMBLY'
              ? 'SUB_ASSEMBLY Sub-Assembly SubAssembly'
              : 'COMPONENT Component';
        return smartMatch(
          q,
          it.name,
          it.description,
          it.make,
          it.categoryName,
          it.revision,
          clsLabel,
          it.hsnCode
        );
      });
    }

    if (fgExcelFilters.classification && fgExcelFilters.classification.length > 0) {
      result = result.filter((it: any) =>
        fgExcelFilters.classification!.includes(it.classification || 'COMPONENT')
      );
    }
    if (fgExcelFilters.name && fgExcelFilters.name.length > 0) {
      result = result.filter((it: any) => fgExcelFilters.name!.includes(it.name?.trim() || 'N/A'));
    }
    if (fgExcelFilters.revision && fgExcelFilters.revision.length > 0) {
      result = result.filter((it: any) => fgExcelFilters.revision!.includes(it.revision?.trim() || 'Rev 1.0'));
    }
    if (fgExcelFilters.make && fgExcelFilters.make.length > 0) {
      result = result.filter((it: any) => fgExcelFilters.make!.includes(it.make?.trim() || 'Unspecified'));
    }
    if (fgExcelFilters.category && fgExcelFilters.category.length > 0) {
      result = result.filter((it: any) =>
        fgExcelFilters.category!.includes(it.categoryName?.trim() || it.categoryCode?.trim() || 'Unassigned')
      );
    }
    if (fgExcelFilters.uom && fgExcelFilters.uom.length > 0) {
      result = result.filter((it: any) => fgExcelFilters.uom!.includes(it.uom?.trim() || 'NOS'));
    }
    if (fgExcelFilters.hsnCode && fgExcelFilters.hsnCode.length > 0) {
      result = result.filter((it: any) => fgExcelFilters.hsnCode!.includes(it.hsnCode?.trim() || 'N/A'));
    }
    if (fgExcelFilters.status && fgExcelFilters.status.length > 0) {
      result = result.filter((it: any) => {
        const itemStatus = it.isActive ? 'Active' : 'Inactive';
        return fgExcelFilters.status!.includes(itemStatus);
      });
    }

    result.sort((a: any, b: any) => {
      let valA: any = a[fgSortField];
      let valB: any = b[fgSortField];
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (valA < valB) return fgSortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return fgSortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [fgItems, fgSearch, fgExcelFilters, fgSortField, fgSortDirection]);

  const hasActiveFgFilters = useMemo(() => {
    return (
      Boolean(fgSearch.trim()) ||
      fgClassificationFilter !== 'ALL' ||
      fgSeriesFilter !== 'ALL' ||
      fgExcelFilters.classification !== null ||
      fgExcelFilters.name !== null ||
      fgExcelFilters.revision !== null ||
      fgExcelFilters.category !== null ||
      fgExcelFilters.series !== null ||
      fgExcelFilters.uom !== null ||
      fgExcelFilters.hsnCode !== null ||
      fgExcelFilters.status !== null
    );
  }, [fgSearch, fgClassificationFilter, fgSeriesFilter, fgExcelFilters]);

  const handleResetFgFilters = () => {
    setFgSearch('');
    setFgClassificationFilter('ALL');
    setFgSeriesFilter('ALL');
    setFgExcelFilters({
      classification: null,
      name: null,
      revision: null,
      make: null,
      category: null,
      series: null,
      uom: null,
      hsnCode: null,
      status: null
    });
    setFgSortField('name');
    setFgSortDirection('asc');
    setFgPage(1);
  };

  // Excel Actions Dropdown
  const [isFgExcelMenuOpen, setIsFgExcelMenuOpen] = useState(false);
  const fgExcelMenuRef = useRef<HTMLDivElement>(null);

  // Click outside to close excel dropdown menu
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (fgExcelMenuRef.current && !fgExcelMenuRef.current.contains(e.target as Node)) {
        setIsFgExcelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Defensive frontend page cap: strictly never render more than fgPageSize (default 50) rows per page
  const paginatedFgItems = useMemo(() => {
    if (filteredAndSortedFgItems.length <= fgPageSize) return filteredAndSortedFgItems;
    const start = (fgPage - 1) * fgPageSize;
    return filteredAndSortedFgItems.slice(start, start + fgPageSize);
  }, [filteredAndSortedFgItems, fgPage, fgPageSize]);

  // Component Export & Template Handlers (single source of truth via designExcelTemplates)
  const handleExportFgExcel = () => {
    setIsFgExcelMenuOpen(false);
    exportFgItemsExcel(filteredAndSortedFgItems);
  };

  const handleDownloadFgTemplate = () => {
    downloadFgTemplateExcel();
  };

  // FG Photo & PDF Handlers
  const handleFgPhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArray = Array.from(e.target.files);
      setFgSelectedPhotoFiles((prev) => [...prev, ...filesArray]);
      const newPreviews = filesArray.map((file) => URL.createObjectURL(file));
      setFgPhotoPreviews((prev) => [...prev, ...newPreviews]);
    }
  };

  const handleRemoveExistingFgPhoto = (index: number) => {
    setFgForm((prev) => {
      const updatedPhotos = prev.photos.filter((_, i) => i !== index);
      return {
        ...prev,
        photos: updatedPhotos,
        photoUrl: updatedPhotos[0] || ''
      };
    });
  };

  const handleRemoveNewFgPhoto = (index: number) => {
    setFgSelectedPhotoFiles((prev) => prev.filter((_, i) => i !== index));
    setFgPhotoPreviews((prev) => {
      if (prev[index]) {
        try {
          URL.revokeObjectURL(prev[index]);
        } catch {
          // ignore
        }
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleFgPdfFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setFgSelectedPdfFile(file);
      setFgPdfPreviewName(file.name);
    }
  };

  const handleRemoveFgPdf = () => {
    setFgSelectedPdfFile(null);
    setFgPdfPreviewName('');
    setFgForm((prev) => ({
      ...prev,
      pdfUrl: '',
      pdfName: ''
    }));
  };

  // FG BOM Line Item Handlers (memoized for fast FgBomEditorPanel rendering; default type = Design Drawing 'FG')
  const handleAddBomItem = useCallback(() => {
    setFgForm((prev) => ({
      ...prev,
      bomItems: [
        ...prev.bomItems,
        {
          itemType: 'FG',
          itemName: '',
          quantity: 1,
          uom: 'NOS',
          description: ''
        }
      ]
    }));
  }, []);

  const handleRemoveBomItem = useCallback((index: number) => {
    setFgForm((prev) => ({
      ...prev,
      bomItems: prev.bomItems.filter((_, i) => i !== index)
    }));
  }, []);

  const handleUpdateBomItem = useCallback((index: number, updates: Partial<BomLineItem>) => {
    setFgForm((prev) => {
      const updated = [...prev.bomItems];
      updated[index] = { ...updated[index], ...updates };
      return { ...prev, bomItems: updated };
    });
  }, []);

  const handleBulkApplyBomItems = useCallback(
    (
      newItems: BomLineItem[],
      increments: Array<{ index: number; addQty: number }>,
      replacements: Array<{ index: number; newQty: number }> = []
    ) => {
      setFgForm((prev) => {
        const nextBom = prev.bomItems.map((row) => ({ ...row }));
        increments.forEach(({ index, addQty }) => {
          if (nextBom[index]) {
            nextBom[index] = {
              ...nextBom[index],
              quantity: Math.round((Number(nextBom[index].quantity || 0) + addQty) * 1000) / 1000
            };
          }
        });
        replacements.forEach(({ index, newQty }) => {
          if (nextBom[index]) {
            nextBom[index] = {
              ...nextBom[index],
              quantity: Math.round(Number(newQty) * 1000) / 1000
            };
          }
        });
        return {
          ...prev,
          bomItems: [...nextBom, ...newItems]
        };
      });
    },
    []
  );

  // Open Create FG Modal
  const handleOpenCreateFg = () => {
    setFgForm({
      name: '',
      classification: 'COMPONENT',
      categoryCode: '',
      categoryName: '',
      series: [],
      revision: 'Rev 1.0',
      description: '',
      make: '',
      uom: 'NOS',
      hsnCode: '8479',
      photos: [],
      photoUrl: '',
      pdfUrl: '',
      pdfName: '',
      bomItems: []
    });
    setFgSelectedPhotoFiles([]);
    setFgPhotoPreviews([]);
    setFgSelectedPdfFile(null);
    setFgPdfPreviewName('');
    setFgFormError('');
    setFgModal({ isOpen: true, mode: 'CREATE' });
  };

  // Open Edit FG Modal
  const handleOpenEditFg = (it: any) => {
    const initialPhotos = Array.isArray(it.photos) ? it.photos : (it.photoUrl ? [it.photoUrl] : []);
    const initialBom = Array.isArray(it.bomItems) ? it.bomItems : [];
    const initialSeries =
      Array.isArray(it.series) && it.series.length > 0
        ? it.series
        : Array.isArray(it.belongsTo)
        ? it.belongsTo
        : [];

    setFgForm({
      name: it.name || '',
      classification: it.classification || 'COMPONENT',
      categoryCode: it.categoryCode || it.categoryName || '',
      categoryName: it.categoryName || it.categoryCode || '',
      series: initialSeries,
      revision: it.revision || 'Rev 1.0',
      description: it.description || '',
      make: it.make || '',
      uom: it.uom || 'NOS',
      hsnCode: it.hsnCode || '8479',
      photos: initialPhotos,
      photoUrl: it.photoUrl || (initialPhotos.length > 0 ? initialPhotos[0] : ''),
      pdfUrl: it.pdfUrl || '',
      pdfName: it.pdfName || '',
      bomItems: initialBom
    });
    setFgSelectedPhotoFiles([]);
    setFgPhotoPreviews([]);
    setFgSelectedPdfFile(null);
    setFgPdfPreviewName(it.pdfName || '');
    setFgFormError('');
    setFgModal({ isOpen: true, mode: 'EDIT', item: it });
  };

  // Open New Revision FG Modal
  const handleOpenRevisionFg = (it: any) => {
    const initialPhotos = Array.isArray(it.photos) ? it.photos : (it.photoUrl ? [it.photoUrl] : []);
    const initialBom = Array.isArray(it.bomItems) ? it.bomItems : [];
    const initialSeries =
      Array.isArray(it.series) && it.series.length > 0
        ? it.series
        : Array.isArray(it.belongsTo)
        ? it.belongsTo
        : [];

    // Calculate next suggested revision code e.g. Rev 1.0 -> Rev 2.0
    let nextRev = 'Rev 2.0';
    const match = (it.revision || '').match(/Rev\s*(\d+(\.\d+)?)/i);
    if (match) {
      const nextNum = (parseFloat(match[1]) + 1).toFixed(1);
      nextRev = `Rev ${nextNum}`;
    }

    setFgForm({
      name: it.name || '',
      classification: it.classification || 'COMPONENT',
      categoryCode: it.categoryCode || it.categoryName || '',
      categoryName: it.categoryName || it.categoryCode || '',
      series: initialSeries,
      revision: nextRev,
      description: it.description || '',
      make: it.make || '',
      uom: it.uom || 'NOS',
      hsnCode: it.hsnCode || '8479',
      photos: initialPhotos,
      photoUrl: it.photoUrl || (initialPhotos.length > 0 ? initialPhotos[0] : ''),
      pdfUrl: it.pdfUrl || '',
      pdfName: it.pdfName || '',
      bomItems: initialBom
    });
    setFgSelectedPhotoFiles([]);
    setFgPhotoPreviews([]);
    setFgSelectedPdfFile(null);
    setFgPdfPreviewName(it.pdfName || '');
    setFgEcnForm({
      changeCategory: 'BOM_UPDATE',
      impactScope: 'INTERCHANGEABLE',
      revisionChangeNotes: ''
    });
    setFgFormError('');
    setFgModal({ isOpen: true, mode: 'REVISION', item: it });
  };

  // Delete or Deactivate FG Item (3-Scenario Policy)
  const handleToggleFgActive = async (it: any) => {
    try {
      const res: any = await deleteFgItem(it.id || it._id).unwrap();
      if (res?.isDeleted) {
        showToast(res.message, 'success');
      } else if (res?.isDeactivated) {
        showToast(res.message, 'info');
      } else {
        showToast(res?.message || 'Updated status.', 'success');
      }
      refetchFg();
    } catch (err: any) {
      showToast(err?.data?.message || 'Could not delete or deactivate item.', 'error');
    }
  };

  // Submit FG Form
  const handleSaveFg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fgForm.name.trim()) {
      setFgFormError('Item Name is compulsory.');
      return;
    }
    if (!fgForm.categoryName.trim()) {
      setFgFormError('Category is compulsory. Please select a category.');
      return;
    }
    if (!fgForm.revision.trim()) {
      setFgFormError('Revision code is compulsory.');
      return;
    }

    // Block duplicate BOM components with exact line numbers
    const bomSeen = new Map<string, number[]>();
    const bomNames = new Map<string, string>();
    (fgForm.bomItems || []).forEach((b, idx) => {
      const k = String(b.itemName || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!k) return;
      if (!bomNames.has(k)) bomNames.set(k, b.itemName.trim());
      const arr = bomSeen.get(k) || [];
      arr.push(idx + 1);
      bomSeen.set(k, arr);
    });
    const bomDupes: string[] = [];
    bomSeen.forEach((lines, key) => {
      if (lines.length > 1) {
        bomDupes.push(`"${bomNames.get(key)}" (Lines #${lines.join(', #')})`);
      }
    });
    if (bomDupes.length > 0) {
      setFgFormError(`Duplicate BOM component(s) found: ${bomDupes.join('; ')}. Please remove duplicates or combine quantities.`);
      return;
    }

    const isRevisionChanging =
      fgModal?.mode === 'REVISION' ||
      (fgModal?.mode === 'EDIT' &&
        fgForm.revision.trim().toLowerCase() !== String(fgModal?.item?.revision || '').trim().toLowerCase());

    if (isRevisionChanging && !fgEcnForm.revisionChangeNotes.trim()) {
      setFgFormError('Please enter Revision Change Notes / ECN details for this revision change.');
      return;
    }

    setIsUploadingFgMedia(true);
    setFgFormError('');

    try {
      const itemSlug = (fgForm.name || 'fg-item')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'fg-item';

      // 1. Upload any newly selected Photos into S3 subfolder design/fg/photos/{itemSlug}/
      let uploadedPhotoUrls = [...fgForm.photos];
      for (const pFile of fgSelectedPhotoFiles) {
        try {
          const base64 = await fileToBase64(pFile);
          const cleanName = pFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const key = `automation-design/fg/photos/${itemSlug}/${Date.now()}_${cleanName}`;
          const uploadRes = await uploadDirectToS3({
            key,
            contentType: pFile.type || 'image/jpeg',
            base64Data: base64
          }).unwrap();
          if (uploadRes?.url) {
            uploadedPhotoUrls.push(uploadRes.url);
          } else {
            uploadedPhotoUrls.push(base64);
          }
        } catch (uploadErr) {
          console.warn('S3 FG photo upload fallback to base64', uploadErr);
          const base64 = await fileToBase64(pFile);
          uploadedPhotoUrls.push(base64);
        }
      }

      // 2. Upload any newly selected PDF into S3 subfolder design/fg/documents/{itemSlug}/
      let finalPdfUrl = fgForm.pdfUrl;
      let finalPdfName = fgForm.pdfName;
      if (fgSelectedPdfFile) {
        try {
          const base64 = await fileToBase64(fgSelectedPdfFile);
          const cleanName = fgSelectedPdfFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const key = `automation-design/fg/documents/${itemSlug}/${Date.now()}_${cleanName}`;
          const uploadRes = await uploadDirectToS3({
            key,
            contentType: fgSelectedPdfFile.type || 'application/pdf',
            base64Data: base64
          }).unwrap();
          finalPdfUrl = uploadRes?.url || base64;
          finalPdfName = fgSelectedPdfFile.name;
        } catch (uploadErr) {
          console.warn('S3 FG PDF upload fallback to base64', uploadErr);
          const base64 = await fileToBase64(fgSelectedPdfFile);
          finalPdfUrl = base64;
          finalPdfName = fgSelectedPdfFile.name;
        }
      }

      const payload = {
        name: fgForm.name.trim(),
        classification: fgForm.classification,
        categoryCode: fgForm.categoryCode,
        categoryName: fgForm.categoryName,
        series: fgForm.series,
        revision: fgForm.revision.trim(),
        description: fgForm.description.trim(),
        make: fgForm.make.trim(),
        uom: fgForm.uom.trim(),
        hsnCode: fgForm.hsnCode.trim(),
        photos: uploadedPhotoUrls,
        photoUrl: uploadedPhotoUrls[0] || null,
        pdfUrl: finalPdfUrl || null,
        pdfName: finalPdfName || null,
        bomItems: fgForm.bomItems
      };

      if (fgModal?.mode === 'CREATE') {
        const res: any = await createFgItem(payload).unwrap();
        showToast(res?.message || 'All set! Design Drawing created successfully.', 'success');
      } else if (fgModal?.mode === 'REVISION') {
        const res: any = await createFgRevision({
          id: fgModal?.item?.id || fgModal?.item?._id,
          ...payload,
          changeCategory: fgEcnForm.changeCategory,
          impactScope: fgEcnForm.impactScope,
          revisionChangeNotes: fgEcnForm.revisionChangeNotes.trim()
        }).unwrap();
        showToast(res?.message || `All set! New revision ${fgForm.revision} created.`, 'success');
      } else {
        const res: any = await updateFgItem({
          id: fgModal?.item?.id || fgModal?.item?._id,
          ...payload,
          ...(isRevisionChanging
            ? {
              changeCategory: fgEcnForm.changeCategory,
              impactScope: fgEcnForm.impactScope,
              revisionChangeNotes: fgEcnForm.revisionChangeNotes.trim()
            }
            : {})
        }).unwrap();
        showToast(res?.message || 'All set! Design Drawing updated.', 'success');
      }

      setFgModal(null);
      refetchFg();
    } catch (err: any) {
      setFgFormError(err?.data?.message || err?.message || 'We could not save this Design Drawing right now.');
    } finally {
      setIsUploadingFgMedia(false);
    }
  };

  // Open FG Preview Dossier Handler
  const handleOpenPreviewFg = (it: any) => {
    setPreviewFgItem(it);
    setActiveFgPreviewTab('details');
    setShowBomCostingSection(false); // Costing section hidden by default
    setFgCostingMode('L2');
    setFgBomViewMode('consolidated');
    setFgBomSearch('');
    setFgBomCategoryFilter('ALL');
    setFgBomPricingFilter('ALL');
    setBomExcelFilters({
      name: null,
      category: null,
      classification: null,
      parentUsage: null,
      vendorStatus: null
    });
    setBomSortField('name');
    setBomSortDirection('asc');
  };

  // Auto-open Master Preview Dossier when navigated via ?preview=<itemCode>
  useEffect(() => {
    if (!deepLinkPreviewCode || currentSubTab !== 'fg') return;
    const targetNorm = deepLinkPreviewCode.trim().toLowerCase();
    const pool = [...fgItems, ...(fgCatalogData?.items || [])];
    const matched = pool.find(
      (it: any) => String(it?.name || '').trim().toLowerCase() === targetNorm
    );
    if (matched) {
      handledDeepLinkRef.current = deepLinkPreviewCode;
      handleOpenPreviewFg(matched);
      setDeepLinkPreviewCode('');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('preview');
        window.history.replaceState({}, '', url.pathname + url.search);
      }
    }
  }, [deepLinkPreviewCode, currentSubTab, fgItems, fgCatalogData]);

  interface SubAssemblyBreakdownItem {
    level: number;
    parentName: string;
    pathLabel: string;
    qty: number;
    uom: string;
  }

  interface BomLineNode {
    key: string;
    level: number;
    rawType: 'FG';
    itemType: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY';
    name: string;
    description: string;
    category: string;
    make: string;
    parentName: string;
    parentUsage: string;
    path: string[];
    subAssemblyBreakdown?: SubAssemblyBreakdownItem[];
    quantity: number;
    directQuantity: number;
    uom: string;
    unitRate: number;
    extendedCost: number;
    hasRate: boolean;
    makeOrVendor: string;
    rawRef?: any;
    children?: BomLineNode[];
  }

  // Recursive Multi-Level BOM & Costing Calculator (Arbitrary Depth L1/L2/L3... + Leaf Consolidation)
  const multiLevelBomData = useMemo(() => {
    if (!previewFgItem) {
      return {
        tree: [] as BomLineNode[],
        consolidated: [] as BomLineNode[],
        expandableKeys: [] as string[],
        maxDepth: 0,
        totalCost: 0,
        totalPartsQty: 0,
        pricedCount: 0,
        missingCount: 0,
        priceCoverage: 0,
        componentCost: 0,
        subAssemblyCost: 0
      };
    }

    const visitedFg = new Set<string>();
    const expandableKeys: string[] = [];
    let maxDepth = 0;

    const parseChildren = (
      lines: any[],
      parentName: string,
      parentPath: string[],
      parentQtyMultiplier: number,
      level: number,
      parentKey: string
    ): BomLineNode[] => {
      if (!Array.isArray(lines)) return [];

      return lines.map((line, idx) => {
        const key = `${parentKey}-${level}-${idx}-${line.itemName || idx}`;
        const directQty = Number(line.quantity || 0);
        const effectiveQty = Number((directQty * parentQtyMultiplier).toFixed(4));
        if (level > maxDepth) maxDepth = level;

        const childFg = catalogFgItems.find(
          (f: any) =>
            (line.itemId && (f.id === line.itemId || f._id === line.itemId)) ||
            f.name?.toLowerCase().trim() === line.itemName?.toLowerCase().trim()
        );
        const rawClass = String(childFg?.classification || 'COMPONENT').toUpperCase().replace(/[-\s]+/g, '_');
        const classification: 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY' =
          rawClass === 'ASSEMBLY'
            ? 'ASSEMBLY'
            : rawClass === 'SUB_ASSEMBLY'
              ? 'SUB_ASSEMBLY'
              : 'COMPONENT';

        const nodeName = line.itemName || childFg?.name || 'Component';
        const nodeUom = line.uom || childFg?.uom || 'NOS';

        let nestedChildren: BomLineNode[] = [];
        if (
          childFg &&
          Array.isArray(childFg.bomItems) &&
          childFg.bomItems.length > 0 &&
          !visitedFg.has(childFg.name)
        ) {
          visitedFg.add(childFg.name);
          nestedChildren = parseChildren(
            childFg.bomItems,
            childFg.name,
            [...parentPath, childFg.name],
            effectiveQty,
            level + 1,
            key
          );
          visitedFg.delete(childFg.name);
        }

        if (nestedChildren.length > 0) {
          expandableKeys.push(key);
        }

        const nestedCost = nestedChildren.reduce((sum, c) => sum + c.extendedCost, 0);
        const ownUnitRate = Number(childFg?.standardRateINR || 0);
        const unitRate =
          nestedChildren.length > 0
            ? directQty > 0
              ? nestedCost / directQty
              : 0
            : ownUnitRate;
        const extendedCost =
          nestedChildren.length > 0 ? nestedCost : effectiveQty * ownUnitRate;
        const itemMake = String(childFg?.make || '').trim();
        const pathLabel = parentPath.join(' › ');

        return {
          key,
          level,
          rawType: 'FG',
          itemType: classification,
          name: nodeName,
          description: line.description || childFg?.description || '',
          category:
            childFg?.categoryName ||
            childFg?.categoryCode ||
            (classification === 'ASSEMBLY'
              ? 'Assembly'
              : classification === 'SUB_ASSEMBLY'
                ? 'Sub-Assembly'
                : 'Component'),
          make: itemMake || '—',
          parentName,
          parentUsage: `L${level} ${parentName}: ${effectiveQty} ${nodeUom}`,
          path: parentPath,
          subAssemblyBreakdown: [
            {
              level,
              parentName,
              pathLabel,
              qty: effectiveQty,
              uom: nodeUom
            }
          ],
          quantity: effectiveQty,
          directQuantity: directQty,
          uom: nodeUom,
          unitRate,
          extendedCost,
          hasRate: unitRate > 0,
          makeOrVendor: itemMake || (childFg?.revision || 'Rev 1.0'),
          rawRef: childFg,
          children: nestedChildren
        };
      });
    };

    const tree = parseChildren(
      previewFgItem.bomItems || [],
      previewFgItem.name,
      [previewFgItem.name],
      1,
      1,
      'root'
    );

    const flattenNodes = (nodes: BomLineNode[]): BomLineNode[] => {
      const list: BomLineNode[] = [];
      nodes.forEach((n) => {
        list.push(n);
        if (n.children && n.children.length > 0) {
          list.push(...flattenNodes(n.children));
        }
      });
      return list;
    };

    const allFlat = flattenNodes(tree);

    let consolidated: BomLineNode[] = [];
    if (fgCostingMode === 'L2') {
      consolidated = tree;
    } else {
      // Consolidate Leaf Components across the entire nested tree (sum qty + per-sub-assembly breakdown)
      const leafNodes = allFlat.filter((n) => !n.children || n.children.length === 0);
      const groupedMap = new Map<string, BomLineNode>();

      leafNodes.forEach((leaf) => {
        const groupKey = leaf.name.trim().toLowerCase();
        const leafPathLabel = leaf.path.join(' › ');
        const existing = groupedMap.get(groupKey);

        if (!existing) {
          groupedMap.set(groupKey, {
            ...leaf,
            key: `consolidated-${groupKey}`,
            subAssemblyBreakdown: [
              {
                level: leaf.level,
                parentName: leaf.parentName,
                pathLabel: leafPathLabel,
                qty: leaf.quantity,
                uom: leaf.uom
              }
            ]
          });
        } else {
          const nextQty = Number((existing.quantity + leaf.quantity).toFixed(4));
          const nextCost = existing.extendedCost + leaf.extendedCost;
          const breakdown = [...(existing.subAssemblyBreakdown || [])];
          const sameBranch = breakdown.find(
            (b) => b.pathLabel === leafPathLabel && b.level === leaf.level
          );
          if (sameBranch) {
            sameBranch.qty = Number((sameBranch.qty + leaf.quantity).toFixed(4));
          } else {
            breakdown.push({
              level: leaf.level,
              parentName: leaf.parentName,
              pathLabel: leafPathLabel,
              qty: leaf.quantity,
              uom: leaf.uom
            });
          }
          existing.quantity = nextQty;
          existing.extendedCost = nextCost;
          existing.subAssemblyBreakdown = breakdown;
          existing.parentUsage = breakdown
            .map((b) => `L${b.level} ${b.parentName}: ${b.qty} ${b.uom}`)
            .join(' | ');
        }
      });

      consolidated = Array.from(groupedMap.values());
    }

    let totalCost = 0;
    let totalPartsQty = 0;
    let pricedCount = 0;
    let missingCount = 0;
    let componentCost = 0;
    let subAssemblyCost = 0;

    consolidated.forEach((part) => {
      totalCost += part.extendedCost;
      totalPartsQty += part.quantity;
      if (part.hasRate) pricedCount++;
      else missingCount++;

      if (part.itemType === 'SUB_ASSEMBLY') subAssemblyCost += part.extendedCost;
      else componentCost += part.extendedCost;
    });

    const totalParts = pricedCount + missingCount;
    const priceCoverage = totalParts > 0 ? Math.round((pricedCount / totalParts) * 100) : 0;

    return {
      tree,
      consolidated,
      expandableKeys,
      maxDepth,
      totalCost,
      totalPartsQty: Number(totalPartsQty.toFixed(2)),
      pricedCount,
      missingCount,
      priceCoverage,
      componentCost,
      subAssemblyCost
    };
  }, [previewFgItem, catalogFgItems, fgCostingMode]);

  // BOM Excel-Style Column Filters State
  const [bomExcelFilters, setBomExcelFilters] = useState<{
    name: string[] | null;
    category: string[] | null;
    classification: string[] | null;
    parentUsage: string[] | null;
    vendorStatus: string[] | null;
  }>({
    name: null,
    category: null,
    classification: null,
    parentUsage: null,
    vendorStatus: null
  });
  const [bomSortField, setBomSortField] = useState<string>('name');
  const [bomSortDirection, setBomSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleBomSortChange = (field: string, direction: 'asc' | 'desc') => {
    setBomSortField(field);
    setBomSortDirection(direction);
  };

  // Distinct values for BOM Excel Column Filters
  const distinctBomNames = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    multiLevelBomData.consolidated.forEach((p) => {
      const val = p.name?.trim() || 'N/A';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [multiLevelBomData.consolidated]);

  const distinctBomCategories = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    multiLevelBomData.consolidated.forEach((p) => {
      const val = p.category?.trim() || 'Unassigned';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [multiLevelBomData.consolidated]);

  const distinctBomClassifications = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    multiLevelBomData.consolidated.forEach((p) => {
      const val = p.itemType === 'SUB_ASSEMBLY' ? 'Sub-Assembly' : 'Component';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [multiLevelBomData.consolidated]);

  const distinctBomParentUsages = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    multiLevelBomData.consolidated.forEach((p) => {
      const entries =
        p.subAssemblyBreakdown && p.subAssemblyBreakdown.length > 0
          ? p.subAssemblyBreakdown
          : [{ parentName: p.parentName || 'Direct' }];
      const uniqueParents = new Set(entries.map((e) => e.parentName?.trim() || 'Direct'));
      uniqueParents.forEach((val) => {
        map.set(val, (map.get(val) || 0) + 1);
      });
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [multiLevelBomData.consolidated]);

  const distinctBomVendorStatuses = useMemo<DistinctValueItem[]>(() => {
    let priced = 0;
    let unpriced = 0;
    multiLevelBomData.consolidated.forEach((p) => {
      if (p.hasRate) priced++;
      else unpriced++;
    });
    const result: DistinctValueItem[] = [];
    if (priced > 0) result.push({ value: 'Priced (Has Rate)', count: priced });
    if (unpriced > 0) result.push({ value: 'Missing Rate', count: unpriced });
    return result;
  }, [multiLevelBomData.consolidated]);

  // Filtered and Sorted BOM Parts
  const filteredBomParts = useMemo(() => {
    let result = [...multiLevelBomData.consolidated];

    if (fgBomSearch.trim()) {
      const q = fgBomSearch.trim();
      result = result.filter((p) =>
        smartMatch(q, p.name, p.description, p.category, p.makeOrVendor, p.parentUsage, p.parentName)
      );
    }

    if (fgBomCategoryFilter !== 'ALL') {
      result = result.filter((p) => p.itemType === fgBomCategoryFilter);
    }

    if (fgBomPricingFilter === 'PRICED') {
      result = result.filter((p) => p.hasRate);
    } else if (fgBomPricingFilter === 'MISSING') {
      result = result.filter((p) => !p.hasRate);
    }

    // Excel Column Filters
    if (bomExcelFilters.name && bomExcelFilters.name.length > 0) {
      result = result.filter((p) => bomExcelFilters.name!.includes(p.name?.trim() || 'N/A'));
    }
    if (bomExcelFilters.category && bomExcelFilters.category.length > 0) {
      result = result.filter((p) => bomExcelFilters.category!.includes(p.category?.trim() || 'Unassigned'));
    }
    if (bomExcelFilters.classification && bomExcelFilters.classification.length > 0) {
      result = result.filter((p) => {
        const label = p.itemType === 'SUB_ASSEMBLY' ? 'Sub-Assembly' : 'Component';
        return bomExcelFilters.classification!.includes(label);
      });
    }
    if (bomExcelFilters.parentUsage && bomExcelFilters.parentUsage.length > 0) {
      result = result.filter((p) => {
        const entries =
          p.subAssemblyBreakdown && p.subAssemblyBreakdown.length > 0
            ? p.subAssemblyBreakdown
            : [{ parentName: p.parentName || 'Direct' }];
        return entries.some((e) => bomExcelFilters.parentUsage!.includes(e.parentName?.trim() || 'Direct'));
      });
    }
    if (bomExcelFilters.vendorStatus && bomExcelFilters.vendorStatus.length > 0) {
      result = result.filter((p) => {
        const status = p.hasRate ? 'Priced (Has Rate)' : 'Missing Rate';
        return bomExcelFilters.vendorStatus!.includes(status);
      });
    }

    // Sorting
    result.sort((a, b) => {
      let valA: any = a[bomSortField as keyof BomLineNode];
      let valB: any = b[bomSortField as keyof BomLineNode];
      if (bomSortField === 'unitRate' || bomSortField === 'extendedCost' || bomSortField === 'quantity') {
        return bomSortDirection === 'asc' ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
      }
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = String(valB ?? '').toLowerCase();
      if (valA < valB) return bomSortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return bomSortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [
    multiLevelBomData.consolidated,
    fgBomSearch,
    fgBomCategoryFilter,
    fgBomPricingFilter,
    bomExcelFilters,
    bomSortField,
    bomSortDirection
  ]);

  const hasActiveBomFilters = useMemo(() => {
    return (
      Boolean(fgBomSearch.trim()) ||
      fgBomCategoryFilter !== 'ALL' ||
      fgBomPricingFilter !== 'ALL' ||
      bomExcelFilters.name !== null ||
      bomExcelFilters.category !== null ||
      bomExcelFilters.classification !== null ||
      bomExcelFilters.parentUsage !== null ||
      bomExcelFilters.vendorStatus !== null
    );
  }, [fgBomSearch, fgBomCategoryFilter, fgBomPricingFilter, bomExcelFilters]);

  const handleResetBomFilters = () => {
    setFgBomSearch('');
    setFgBomCategoryFilter('ALL');
    setFgBomPricingFilter('ALL');
    setBomExcelFilters({
      name: null,
      category: null,
      classification: null,
      parentUsage: null,
      vendorStatus: null
    });
    setBomSortField('name');
    setBomSortDirection('asc');
  };

  // BOM Category counts for filter pills (Components & Sub-Assemblies only)
  const bomCategoryCounts = useMemo(() => {
    const counts = { ALL: 0, COMPONENT: 0, SUB_ASSEMBLY: 0 };
    multiLevelBomData.consolidated.forEach((p) => {
      counts.ALL++;
      if (p.itemType === 'SUB_ASSEMBLY') counts.SUB_ASSEMBLY++;
      else counts.COMPONENT++;
    });
    return counts;
  }, [multiLevelBomData.consolidated]);

  const { data: crmMastersData } = useGetCrmMastersQuery(undefined);
  const designCompanyProfile = useMemo(() => {
    const c = crmMastersData?.masters?.companyBillingInfo;
    return normalizeCompanyPdfProfile(
      c
        ? {
            legalName: c.companyName,
            tagline: c.tagline,
            logoUrl: c.pdfHeaderBannerUrl || c.logoPlateUrl,
            iconUrl: c.logoIconUrl,
            address: c.worksAddress,
            phone: c.phone,
            email: c.email,
            website: c.website,
            gstin: c.gstin,
            pan: c.pan
          }
        : undefined
    );
  }, [crmMastersData]);

  // Export BOM to genuine .xlsx workbook (unified mhExcelExport)
  const handleExportBomExcel = () => {
    if (!previewFgItem) return;
    const parts = multiLevelBomData.consolidated;
    exportMhExcelWorkbook({
      filePrefix: `MH_BOM_${previewFgItem.name || 'Assembly'}_${fgCostingMode}`,
      companyName: designCompanyProfile.legalName,
      sheets: [
        {
          name: 'Consolidated BOM',
          title: `Bill of Materials — ${previewFgItem.name} (${previewFgItem.revision || 'Rev 1.0'})`,
          subtitle: `Classification: ${previewFgItem.classification || 'ASSEMBLY'} • Costing: ${fgCostingMode}`,
          headers: [
            '#',
            'Component / Drawing No.',
            'Description',
            'Classification',
            'Category',
            'Sub-Assembly Usage',
            'Total Qty',
            'UOM',
            'Unit Rate (INR)',
            'Extended Cost (INR)'
          ],
          rows: parts.map((p, idx) => [
            idx + 1,
            p.name,
            p.description || '',
            p.itemType,
            p.category || '',
            p.parentUsage || '',
            Number(p.quantity || 0),
            p.uom || 'Nos',
            Number((p.unitRate || 0).toFixed(2)),
            Number((p.extendedCost || 0).toFixed(2))
          ])
        }
      ]
    });
    showToast('All set! BOM exported as Excel (.xlsx).', 'success');
  };

  // Unified crisp corporate BOM PDF generator (replaces raw window.print())
  const handlePrintBomPdf = () => {
    if (!previewFgItem) return;
    const parts = multiLevelBomData.consolidated;
    const totalCost = parts.reduce((sum, p) => sum + Number(p.extendedCost || 0), 0);
    const bodyHtml = `
      <div class="mh-doc">
        ${buildMhPdfHeaderHtml({
          company: designCompanyProfile,
          documentTitle: 'BILL OF MATERIALS (BOM)',
          metaRightHtml: `
            <div class="mh-mono mh-bold" style="color:#ea580c;">${escapePdfHtml(previewFgItem.name)}</div>
            <div class="mh-muted">Revision: <b>${escapePdfHtml(previewFgItem.revision || 'Rev 1.0')}</b></div>
          `
        })}
        <div class="mh-body">
          <div class="mh-grid-3">
            <div class="mh-card">
              <div class="mh-card-title">Assembly / Part</div>
              <div class="mh-mono mh-bold">${escapePdfHtml(previewFgItem.name)}</div>
              ${previewFgItem.description ? `<div class="mh-muted">${escapePdfHtml(previewFgItem.description)}</div>` : ''}
            </div>
            <div class="mh-card">
              <div class="mh-card-title">Classification &amp; Category</div>
              <div class="mh-bold">${escapePdfHtml(previewFgItem.classification || 'ASSEMBLY')}</div>
              <div class="mh-muted">${escapePdfHtml(previewFgItem.categoryName || previewFgItem.categoryCode || '—')}</div>
            </div>
            <div class="mh-card">
              <div class="mh-card-title">Summary</div>
              <div class="mh-kv-row"><span class="mh-kv-k">Total Items:</span><span class="mh-kv-v mh-mono">${parts.length}</span></div>
              <div class="mh-kv-row"><span class="mh-kv-k">Est. Cost:</span><span class="mh-kv-v mh-mono">₹${totalCost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span></div>
            </div>
          </div>

          <table class="mh-table">
            <thead>
              <tr>
                <th style="width:5%;" class="mh-center">#</th>
                <th style="width:24%;">Component / Drawing</th>
                <th style="width:14%;">Type</th>
                <th style="width:27%;">Sub-Assembly Usage</th>
                <th style="width:10%;" class="mh-right">Qty</th>
                <th style="width:10%;" class="mh-right">Rate (₹)</th>
                <th style="width:10%;" class="mh-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              ${
                parts.length === 0
                  ? '<tr><td colspan="7" class="mh-center mh-muted">No BOM items attached.</td></tr>'
                  : parts
                      .map(
                        (p, idx) => `
                      <tr>
                        <td class="mh-center mh-mono">${idx + 1}</td>
                        <td>
                          <div class="mh-bold">${escapePdfHtml(p.name)}</div>
                          ${p.description ? `<div class="mh-muted">${escapePdfHtml(p.description)}</div>` : ''}
                        </td>
                        <td class="mh-mono">${escapePdfHtml(p.itemType)}</td>
                        <td class="mh-muted">${escapePdfHtml(p.parentUsage || '—')}</td>
                        <td class="mh-right mh-mono mh-bold">${escapePdfHtml(p.quantity)} ${escapePdfHtml(p.uom)}</td>
                        <td class="mh-right mh-mono">${Number(p.unitRate || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                        <td class="mh-right mh-mono mh-bold">${Number(p.extendedCost || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                      </tr>`
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
        ${buildMhPdfFooterHtml({
          company: designCompanyProfile,
          documentNumber: `${previewFgItem.name} (${previewFgItem.revision || 'Rev 1.0'})`,
          leftSignatoryLabel: 'Prepared By (Design)',
          rightSignatoryLabel: 'Approved By (Engineering)'
        })}
      </div>
    `;
    printMhHtmlDocument({
      documentTitle: `MH_BOM_${previewFgItem.name || 'Assembly'}`,
      bodyHtml,
      orientation: 'portrait',
      marginMm: 8
    });
  };

  // Toggle tree node expansion
  const toggleTreeNode = (key: string) => {
    setExpandedTreeNodes((prev) => ({
      ...prev,
      [key]: prev[key] === undefined ? false : !prev[key]
    }));
  };

  // Quick Rate Modal Handlers
  const handleOpenQuickRate = (part: any) => {
    setQuickRateModal({
      isOpen: true,
      item: part.rawRef,
      name: part.name,
      uom: part.uom,
      rate: part.unitRate || 0
    });
  };

  const handleSaveQuickRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickRateModal) return;
    showToast('Standard rates are managed in Purchase → Price List.', 'info');
    setQuickRateModal(null);
  };

  // Filter BO & FG items by search
  const filteredBoAndFgItems = useMemo(() => {
    if (!searchTerm.trim()) return boAndFgItems;
    const q = searchTerm.toLowerCase();
    return boAndFgItems.filter(
      (it: any) =>
        it.itemCode?.toLowerCase().includes(q) ||
        it.itemName?.toLowerCase().includes(q) ||
        it.category?.toLowerCase().includes(q) ||
        it.subAssemblyGroup?.toLowerCase().includes(q) ||
        it.drawingNumber?.toLowerCase().includes(q)
    );
  }, [boAndFgItems, searchTerm]);

  // Distinct Category values for Excel column filters

  const distinctCategoryNames = useMemo<DistinctValueItem[]>(() => {
    const map = new Map<string, number>();
    categories.forEach((cat: any) => {
      const val = cat.name || 'N/A';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [categories]);

  const distinctCategoryStatuses = useMemo<DistinctValueItem[]>(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    categories.forEach((cat: any) => {
      if (cat.isActive !== false) activeCount++;
      else inactiveCount++;
    });
    const result: DistinctValueItem[] = [];
    if (activeCount > 0) result.push({ value: 'Active', count: activeCount });
    if (inactiveCount > 0) result.push({ value: 'Inactive', count: inactiveCount });
    return result;
  }, [categories]);

  // Filtered and Sorted Categories (Simplified: Name + Description + Status)
  const filteredAndSortedCategories = useMemo(() => {
    let result = [...categories];

    if (categorySearch.trim()) {
      const q = categorySearch.toLowerCase().trim();
      result = result.filter(
        (c: any) =>
          c.name?.toLowerCase().includes(q) ||
          c.description?.toLowerCase().includes(q)
      );
    }

    if (categoryExcelFilters.name && categoryExcelFilters.name.length > 0) {
      result = result.filter((c: any) => categoryExcelFilters.name!.includes(c.name || 'N/A'));
    }
    if (categoryExcelFilters.status && categoryExcelFilters.status.length > 0) {
      result = result.filter((c: any) => {
        const status = c.isActive !== false ? 'Active' : 'Inactive';
        return categoryExcelFilters.status!.includes(status);
      });
    }

    result.sort((a: any, b: any) => {
      let valA: any = a[categorySortField];
      let valB: any = b[categorySortField];
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (valA < valB) return categorySortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return categorySortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [categories, categorySearch, categoryExcelFilters, categorySortField, categorySortDirection]);

  const hasActiveCategoryFilters = useMemo(() => {
    return (
      Boolean(categorySearch.trim()) ||
      categoryExcelFilters.name !== null ||
      categoryExcelFilters.status !== null
    );
  }, [categorySearch, categoryExcelFilters]);

  const handleResetCategoryFilters = () => {
    setCategorySearch('');
    setCategoryExcelFilters({
      name: null,
      status: null
    });
    setCategorySortField('name');
    setCategorySortDirection('asc');
  };

  // Open Create Category Modal
  const handleOpenCreateCategory = () => {
    setCategoryForm({
      name: '',
      description: '',
      isActive: true
    });
    setCategoryFormError('');
    setCategoryModal({ isOpen: true, mode: 'CREATE' });
  };

  // Open Edit Category Modal
  const handleOpenEditCategory = (cat: any) => {
    setCategoryForm({
      name: cat.name || '',
      description: cat.description || '',
      isActive: cat.isActive !== false
    });
    setCategoryFormError('');
    setCategoryModal({ isOpen: true, mode: 'EDIT', item: cat });
  };

  // Toggle Category Active Status
  const handleToggleCategoryActive = async (cat: any) => {
    try {
      const res: any = await deleteCategory(cat.id || cat._id).unwrap();
      showToast(res?.message || 'Updated category status.', 'success');
      refetchCategories();
    } catch (err: any) {
      showToast(err?.data?.message || 'Could not update category status.', 'error');
    }
  };

  // Submit Category Form (Name + Description only)
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      setCategoryFormError('Category Name is compulsory.');
      return;
    }

    setCategoryFormError('');

    try {
      if (categoryModal?.mode === 'CREATE') {
        const res: any = await createCategory({
          name: categoryForm.name.trim(),
          description: categoryForm.description.trim()
        }).unwrap();
        showToast(res?.message || 'All set! Category created successfully.', 'success');
      } else {
        const res: any = await updateCategory({
          id: categoryModal?.item?.id || categoryModal?.item?._id,
          name: categoryForm.name.trim(),
          description: categoryForm.description.trim(),
          isActive: categoryForm.isActive
        }).unwrap();
        showToast(res?.message || 'All set! Category updated successfully.', 'success');
      }

      setCategoryModal(null);
      refetchCategories();
    } catch (err: any) {
      setCategoryFormError(err?.data?.message || err?.message || 'We could not save this category right now.');
    }
  };

  // Sub-Stage Distinct Values for Column-Based Excel Filters
  const distinctSubStageNames = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    subStages.forEach((s: any) => {
      const val = (s.name || s.subStageName || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [subStages]);

  const distinctSubStageStatuses = useMemo<DistinctValueItem[]>(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    subStages.forEach((s: any) => {
      if (s.isActive !== false) activeCount++;
      else inactiveCount++;
    });
    const items: DistinctValueItem[] = [];
    if (activeCount > 0) items.push({ value: 'Active', count: activeCount });
    if (inactiveCount > 0) items.push({ value: 'Inactive', count: inactiveCount });
    return items;
  }, [subStages]);

  // Sub-Stage Filtered and Sorted Table Data
  const filteredAndSortedSubStages = useMemo(() => {
    let result = [...subStages];

    // 1. In-line search
    if (subStageSearch.trim()) {
      const q = subStageSearch.toLowerCase().trim();
      result = result.filter(
        (s: any) =>
          (s.name || s.subStageName || '').toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q)
      );
    }

    // 2. Excel filter: Name
    if (subStageExcelFilters.name && subStageExcelFilters.name.length > 0) {
      result = result.filter((s: any) =>
        subStageExcelFilters.name!.includes((s.name || s.subStageName || '').trim())
      );
    }

    // 3. Excel filter: Status
    if (subStageExcelFilters.status && subStageExcelFilters.status.length > 0) {
      result = result.filter((s: any) => {
        const statusStr = s.isActive !== false ? 'Active' : 'Inactive';
        return subStageExcelFilters.status!.includes(statusStr);
      });
    }

    // 4. Sorting
    result.sort((a: any, b: any) => {
      let valA: any = a[subStageSortField] || a.name || a.subStageName;
      let valB: any = b[subStageSortField] || b.name || b.subStageName;
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (valA < valB) return subStageSortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return subStageSortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [subStages, subStageSearch, subStageExcelFilters, subStageSortField, subStageSortDirection]);

  const hasActiveSubStageFilters = useMemo(() => {
    return (
      Boolean(subStageSearch.trim()) ||
      subStageExcelFilters.name !== null ||
      subStageExcelFilters.status !== null
    );
  }, [subStageSearch, subStageExcelFilters]);

  const handleResetSubStageFilters = () => {
    setSubStageSearch('');
    setSubStageExcelFilters({
      name: null,
      status: null
    });
    setSubStageSortField('name');
    setSubStageSortDirection('asc');
  };

  const handleOpenCreateSubStage = () => {
    setSubStageForm({
      name: '',
      description: '',
      isActive: true
    });
    setSubStageFormError('');
    setSubStageModal({ isOpen: true, mode: 'CREATE' });
  };

  const handleOpenEditSubStage = (s: any) => {
    setSubStageForm({
      name: s.name || s.subStageName || '',
      description: s.description || '',
      isActive: s.isActive !== false
    });
    setSubStageFormError('');
    setSubStageModal({ isOpen: true, mode: 'EDIT', item: s });
  };

  const handleToggleSubStageActive = async (s: any) => {
    try {
      const res: any = await updateSubStage({
        id: s.id || s._id,
        isActive: s.isActive === false ? true : false,
        departmentModule: 'automation-design'
      }).unwrap();
      showToast(res?.message || 'Updated sub-stage status.', 'success');
      refetchSubStages();
    } catch (err: any) {
      showToast(err?.data?.message || 'Could not update sub-stage status.', 'error');
    }
  };

  const handleSaveSubStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subStageForm.name.trim()) {
      setSubStageFormError('Sub-Stage Name is compulsory.');
      return;
    }

    setSubStageFormError('');

    try {
      if (subStageModal?.mode === 'CREATE') {
        const res: any = await createSubStage({
          name: subStageForm.name.trim(),
          description: subStageForm.description.trim(),
          departmentModule: 'automation-design'
        }).unwrap();
        showToast(res?.message || 'All set! Sub-stage created successfully.', 'success');
      } else {
        const res: any = await updateSubStage({
          id: subStageModal?.item?.id || subStageModal?.item?._id,
          name: subStageForm.name.trim(),
          description: subStageForm.description.trim(),
          isActive: subStageForm.isActive,
          departmentModule: 'automation-design'
        }).unwrap();
        showToast(res?.message || 'All set! Sub-stage updated successfully.', 'success');
      }

      setSubStageModal(null);
      refetchSubStages();
    } catch (err: any) {
      setSubStageFormError(err?.data?.message || err?.message || 'We could not save this sub-stage right now.');
    }
  };

  // Filter team users by search
  const filteredTeam = useMemo(() => {
    if (!searchTerm.trim()) return teamUsers;
    const q = searchTerm.toLowerCase();
    return teamUsers.filter(
      (u: any) =>
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.phone?.toLowerCase().includes(q) ||
        u.roleName?.toLowerCase().includes(q) ||
        u.designation?.toLowerCase().includes(q) ||
        u.department?.toLowerCase().includes(q)
    );
  }, [teamUsers, searchTerm]);

  // Team summary metrics
  const teamMetrics = useMemo(() => {
    const total = teamUsers.length;
    const activeTeamCount = teamData?.activeTeamCount ?? teamUsers.filter((u: any) => u.isInTeam).length;
    const online = teamUsers.filter((u: any) => u.isOnline).length;
    return { total, activeTeamCount, online };
  }, [teamUsers, teamData?.activeTeamCount]);

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-semibold text-white transition-all ${toastMessage.type === 'success'
            ? 'bg-emerald-600'
            : toastMessage.type === 'info'
              ? 'bg-slate-800'
              : 'bg-red-600'
            }`}
        >
          {toastMessage.type === 'success' ? (
            <CheckCircle2 size={16} />
          ) : toastMessage.type === 'info' ? (
            <AlertTriangle size={16} className="text-amber-400" />
          ) : (
            <AlertCircle size={16} />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Top Button-Type Sub-Tabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Design & Drawing Components */}
          <Link
            href={`${routeBase}/masters/fg`}
            className={`px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-1.5 ${currentSubTab === 'fg'
              ? 'bg-orange-500 text-white font-semibold shadow-xs shadow-orange-500/20'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
              }`}
          >
            <Boxes size={14} />
            <span>Design &amp; Drawing Components</span>
            {currentSubTab === 'fg' && fgTotalCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-white text-orange-600 font-bold">
                {fgTotalCount}
              </span>
            )}
          </Link>

          {/* Category Master Sub-Tab */}
          <Link
            href={`${routeBase}/masters/categories`}
            className={`px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-1.5 ${currentSubTab === 'categories'
              ? 'bg-orange-500 text-white font-semibold shadow-xs shadow-orange-500/20'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
              }`}
          >
            <Layers size={14} />
            <span>Category</span>
            {componentCategories.length > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${currentSubTab === 'categories' ? 'bg-white text-orange-600' : 'bg-slate-200 text-slate-700'
                  }`}
              >
                {componentCategories.length}
              </span>
            )}
          </Link>

          {/* Project Sub-Stages */}
          <Link
            href={`${routeBase}/masters/sub-stages`}
            className={`px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-1.5 ${currentSubTab === 'sub-stages'
              ? 'bg-orange-500 text-white font-semibold shadow-xs shadow-orange-500/20'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
              }`}
          >
            <Workflow size={14} />
            <span>Sub-Stages</span>
            {subStages.length > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${currentSubTab === 'sub-stages' ? 'bg-white text-orange-600' : 'bg-slate-200 text-slate-700'
                  }`}
              >
                {subStages.length}
              </span>
            )}
          </Link>

          {/* Settings */}
          <Link
            href={`${routeBase}/masters/settings/prefix`}
            className={`px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-1.5 ${currentSubTab === 'settings'
              ? 'bg-orange-500 text-white font-semibold shadow-xs shadow-orange-500/20'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
              }`}
          >
            <Settings size={14} />
            <span>Settings</span>
          </Link>

          {/* Design Team */}
          <Link
            href={`${routeBase}/masters/team`}
            className={`px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-1.5 ${currentSubTab === 'team'
              ? 'bg-orange-500 text-white font-semibold shadow-xs shadow-orange-500/20'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 font-medium'
              }`}
          >
            <Users size={14} />
            <span>Design Team</span>
            {teamUsers.length > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${currentSubTab === 'team' ? 'bg-white text-orange-600' : 'bg-slate-200 text-slate-700'
                  }`}
              >
                {teamUsers.length}
              </span>
            )}
          </Link>
        </div>

        {/* Search Input (Shown for other tabs with table searches) */}
        {currentSubTab !== 'prefix-policy' && currentSubTab !== 'fg' && currentSubTab !== 'belongs-to' && (
          <div className="relative w-full sm:w-60">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                currentSubTab === 'team'
                  ? 'Search team members...'
                  : `Search ${currentSubTab.toUpperCase()}...`
              }
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:bg-white focus:border-orange-500 text-slate-800"
            />
          </div>
        )}
      </div>


      {/* SUB-TAB 2: FG ITEMS */}
      {currentSubTab === 'fg' && (
        <div className="space-y-4">
          {/* Quick Series Filter Pills (All + 7 Official Series with Live DB Counts) */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'ALL', label: 'All', count: fgSeriesCounts.ALL ?? fgTotalCount },
              ...DESIGN_SERIES_OPTIONS.map((opt) => ({
                key: opt,
                label: opt,
                count: fgSeriesCounts[opt] || 0
              }))
            ].map((pill) => {
              const isActive =
                fgExcelFilters.series && fgExcelFilters.series.length > 0
                  ? fgExcelFilters.series.length === 1 && fgExcelFilters.series[0] === pill.key
                  : fgSeriesFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    setFgSeriesFilter(pill.key);
                    setFgExcelFilters((prev) => ({ ...prev, series: null }));
                    setFgPage(1);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-extrabold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dedicated In-Line Table Action Toolbar (Search on Left, Add New & Reset on Right) */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {/* Left: Dedicated In-Line Search Bar */}
            <div className="relative flex-1 min-w-[260px] max-w-lg">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search components, sub-assemblies, assemblies by name, code, category, HSN..."
                value={fgSearch}
                onChange={(e) => setFgSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium transition-all"
              />
              {fgSearch && (
                <button
                  type="button"
                  onClick={() => setFgSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Right: Excel Actions + Reset Filters + Add FG Item Button */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Excel Actions Dropdown Menu */}
              <div className="relative" ref={fgExcelMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsFgExcelMenuOpen((prev) => !prev)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all cursor-pointer shadow-2xs"
                  title="Excel Export, Import & Template Actions"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Excel Actions</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>

                {isFgExcelMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40 animate-in fade-in zoom-in-95 duration-100">
                    <button
                      type="button"
                      onClick={handleExportFgExcel}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-orange-600 flex items-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-slate-400" />
                      <span>Export Design Drawings (Excel)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsFgExcelMenuOpen(false);
                        setIsFgBulkImportOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-orange-600 flex items-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-emerald-600" />
                      <span>Import in Bulk (Excel / CSV)</span>
                    </button>

                    <div className="border-t border-slate-100 my-1" />

                    <button
                      type="button"
                      onClick={() => {
                        setIsFgExcelMenuOpen(false);
                        handleDownloadFgTemplate();
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-orange-600 flex items-center gap-2 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-orange-500" />
                      <span>Download Sample Template</span>
                    </button>
                  </div>
                )}
              </div>

              {hasActiveFgFilters && (
                <button
                  type="button"
                  onClick={handleResetFgFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-all cursor-pointer shadow-2xs"
                  title="Reset all active column filters and search"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenCreateFg}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-all"
              >
                <Plus size={14} />
                <span>Add Component</span>
              </button>
            </div>
          </div>

          {/* FG Items Table with Column-Based Excel Filters */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs">
            <TablePagination
              position="top"
              page={fgPage}
              pageSize={fgPageSize}
              total={fgTotalCount}
              onPageChange={setFgPage}
              onPageSizeChange={(nextSize) => {
                setFgPageSize(nextSize);
                setFgPage(1);
              }}
              isFetching={isFgFetching}
              itemLabel="components"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                  <tr>
                    {/* Non-Filter Header: Row Serial Number */}
                    <th className="py-3 px-4 w-12 text-center">#</th>

                    {/* Excel Filter: Classification */}
                    <th className="py-3 px-4 min-w-[150px]">
                      <ExcelColumnFilter
                        title="Classification"
                        columnKey="classification"
                        distinctValues={distinctFgClassifications}
                        selectedValues={fgExcelFilters.classification}
                        onFilterChange={(selected) => {
                          setFgExcelFilters((prev) => ({ ...prev, classification: selected }));
                          if (selected && selected.length === 1 && (selected[0] === 'COMPONENT' || selected[0] === 'SUB_ASSEMBLY' || selected[0] === 'ASSEMBLY')) {
                            setFgClassificationFilter(selected[0]);
                          } else {
                            setFgClassificationFilter('ALL');
                          }
                          setFgPage(1);
                        }}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                      />
                    </th>

                    {/* Excel Filter: Item Name */}
                    <th className="py-3 px-4 min-w-[240px]">
                      <ExcelColumnFilter
                        title="Item Name *"
                        columnKey="name"
                        distinctValues={distinctFgNames}
                        selectedValues={fgExcelFilters.name}
                        onFilterChange={(selected) => setFgExcelFilters((prev) => ({ ...prev, name: selected }))}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                      />
                    </th>

                    {/* Excel Filter: Revision */}
                    <th className="py-3 px-4 text-center min-w-[110px]">
                      <ExcelColumnFilter
                        title="Revision"
                        columnKey="revision"
                        distinctValues={distinctFgRevisions}
                        selectedValues={fgExcelFilters.revision}
                        onFilterChange={(selected) => setFgExcelFilters((prev) => ({ ...prev, revision: selected }))}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                        align="left"
                      />
                    </th>

                    {/* Non-Filter Header: Description */}
                    <th className="py-3 px-4 min-w-[200px]">Description &amp; Specifications</th>

                    {/* Excel Filter: Make / Brand */}
                    <th className="py-3 px-4 min-w-[140px]">
                      <ExcelColumnFilter
                        title="Make / Brand"
                        columnKey="make"
                        distinctValues={distinctFgMakes}
                        selectedValues={fgExcelFilters.make}
                        onFilterChange={(selected) => setFgExcelFilters((prev) => ({ ...prev, make: selected }))}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                      />
                    </th>

                    {/* Excel Filter: Category */}
                    <th className="py-3 px-4 min-w-[190px]">
                      <ExcelColumnFilter
                        title="Category"
                        columnKey="categoryName"
                        distinctValues={distinctFgCategories}
                        selectedValues={fgExcelFilters.category}
                        onFilterChange={(selected) => setFgExcelFilters((prev) => ({ ...prev, category: selected }))}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                      />
                    </th>

                    {/* Excel Filter: Series */}
                    <th className="py-3 px-4 min-w-[160px]">
                      <ExcelColumnFilter
                        title="Series"
                        columnKey="series"
                        distinctValues={distinctFgSeries}
                        selectedValues={fgExcelFilters.series}
                        onFilterChange={(selected) => {
                          setFgExcelFilters((prev) => ({ ...prev, series: selected }));
                          if (selected && selected.length === 1) {
                            setFgSeriesFilter(selected[0]);
                          } else {
                            setFgSeriesFilter('ALL');
                          }
                          setFgPage(1);
                        }}
                      />
                    </th>

                    {/* Non-Filter Header: BOM Materials */}
                    <th className="py-3 px-4 text-center min-w-[120px]">BOM Attached</th>

                    {/* Excel Filter: Primary UOM */}
                    <th className="py-3 px-4 text-center min-w-[90px]">
                      <ExcelColumnFilter
                        title="UOM"
                        columnKey="uom"
                        distinctValues={distinctFgUoms}
                        selectedValues={fgExcelFilters.uom}
                        onFilterChange={(selected) => setFgExcelFilters((prev) => ({ ...prev, uom: selected }))}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                        align="left"
                      />
                    </th>

                    {/* Excel Filter: HSN Code */}
                    <th className="py-3 px-4 text-center min-w-[110px]">
                      <ExcelColumnFilter
                        title="HSN Code"
                        columnKey="hsnCode"
                        distinctValues={distinctFgHsns}
                        selectedValues={fgExcelFilters.hsnCode}
                        onFilterChange={(selected) => setFgExcelFilters((prev) => ({ ...prev, hsnCode: selected }))}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                        align="left"
                      />
                    </th>

                    {/* Excel Filter: Status */}
                    <th className="py-3 px-4 text-center min-w-[100px]">
                      <ExcelColumnFilter
                        title="Status"
                        columnKey="status"
                        distinctValues={distinctFgStatuses}
                        selectedValues={fgExcelFilters.status}
                        onFilterChange={(selected) => setFgExcelFilters((prev) => ({ ...prev, status: selected }))}
                        currentSortField={fgSortField}
                        currentSortDirection={fgSortDirection}
                        onSortChange={handleFgSortChange}
                        align="right"
                      />
                    </th>

                    {/* Non-Filter Header: Actions */}
                    <th className="py-3 px-4 text-center min-w-[110px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isFgLoading ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-slate-400">
                        Loading Finished Goods Items...
                      </td>
                    </tr>
                  ) : filteredAndSortedFgItems.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                          <Boxes size={32} className="text-slate-300" />
                          <span className="text-xs font-semibold text-slate-600">
                            {hasActiveFgFilters ? 'No Design Drawings match your filters' : 'No Design Drawings found'}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {hasActiveFgFilters
                              ? 'Try clearing column filters or search term'
                              : 'Click "Add Design Drawing" to create your first component, sub-assembly, or assembly.'}
                          </span>
                          {hasActiveFgFilters && (
                            <button
                              type="button"
                              onClick={handleResetFgFilters}
                              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 transition-all cursor-pointer shadow-xs"
                            >
                              <RotateCcw size={13} />
                              <span>Reset All Filters</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedFgItems.map((item: any, idx: number) => {
                      const bomCount = Array.isArray(item.bomItems) ? item.bomItems.length : 0;
                      const isAssembly = item.classification === 'ASSEMBLY';
                      const isSubAssembly = item.classification === 'SUB_ASSEMBLY';

                      return (
                        <tr
                          key={item.id || idx}
                          onDoubleClick={() => handleOpenPreviewFg(item)}
                          title="Double-click row to preview details, BOM & audit trail"
                          className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                        >
                          <td className="py-3 px-4 text-center font-mono text-slate-400">
                            {(fgPage - 1) * fgPageSize + idx + 1}
                          </td>

                          {/* Classification Badge */}
                          <td className="py-3 px-4">
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border tracking-wider uppercase inline-flex items-center gap-1 ${isAssembly
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : isSubAssembly
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                                }`}
                            >
                              {isAssembly ? 'Assembly' : isSubAssembly ? 'Sub-Assembly' : 'Component'}
                            </span>
                          </td>

                          {/* Item Name + Attachment Icons */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenPreviewFg(item)}
                                className="font-extrabold text-slate-900 hover:text-orange-600 transition-colors text-left cursor-pointer group block"
                                title="Click to view full preview & audit trail"
                              >
                                <span className="underline decoration-slate-300 group-hover:decoration-orange-500 underline-offset-2">
                                  {item.name}
                                </span>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                {((Array.isArray(item.photos) && item.photos.length > 0) || item.photoUrl) && (
                                  <span
                                    className="p-1 rounded-md bg-amber-50 text-amber-700 border border-amber-200"
                                    title={`${(item.photos?.length) || 1} photo(s) attached`}
                                  >
                                    <ImageIcon size={11} />
                                  </span>
                                )}
                                {item.pdfUrl && (
                                  <span
                                    className="p-1 rounded-md bg-red-50 text-red-600 border border-red-200"
                                    title="Technical drawing / datasheet PDF attached"
                                  >
                                    <FileText size={11} />
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Revision Pill & ECN Badge */}
                          <td className="py-3 px-4 text-center">
                            <div className="inline-flex flex-col items-center gap-0.5">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300">
                                {item.revision || 'Rev 1.0'}
                              </span>
                              {item.ecnNumber && (
                                <span
                                  title={item.revisionChangeNotes || item.ecnNumber}
                                  className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-orange-50 text-orange-700 border border-orange-200"
                                >
                                  {item.ecnNumber}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Description */}
                          <td className="py-3 px-4">
                            <div className="text-[11px] text-slate-600 max-w-xs truncate" title={item.description}>
                              {item.description || '—'}
                            </div>
                          </td>

                          {/* Make / Brand */}
                          <td className="py-3 px-4 font-semibold text-slate-800">
                            {item.make ? (
                              <span className="px-2 py-0.5 rounded-md text-[11px] bg-slate-100 border border-slate-200">
                                {item.make}
                              </span>
                            ) : (
                              <span className="text-slate-300 italic">—</span>
                            )}
                          </td>

                          {/* Category */}
                          <td className="py-3 px-4">
                            <span className="text-slate-700 font-medium">
                              {item.categoryName || item.categoryCode || '—'}
                            </span>
                          </td>

                          {/* Series */}
                          <td className="py-3 px-4">
                            {(() => {
                              const seriesTags: string[] =
                                Array.isArray(item.series) && item.series.length > 0
                                  ? item.series
                                  : Array.isArray(item.belongsTo)
                                  ? item.belongsTo
                                  : [];
                              return seriesTags.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {seriesTags.slice(0, 3).map((tag: string) => (
                                    <span
                                      key={tag}
                                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                  {seriesTags.length > 3 && (
                                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                                      +{seriesTags.length - 3}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-300 italic">—</span>
                              );
                            })()}
                          </td>

                          {/* BOM Attached Count */}
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${bomCount > 0
                                ? 'bg-orange-50 text-orange-700 border-orange-200'
                                : 'bg-slate-50 text-slate-400 border-slate-200'
                                }`}
                            >
                              {bomCount} {bomCount === 1 ? 'Material' : 'Materials'}
                            </span>
                          </td>

                          {/* Primary UOM */}
                          <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                            {item.uom || 'NOS'}
                          </td>

                          {/* HSN Code */}
                          <td className="py-3 px-4 text-center font-mono text-slate-600">
                            {item.hsnCode || '8479'}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${item.isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                                }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${item.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
                              />
                              <span>{item.isActive ? 'Active' : 'Inactive'}</span>
                            </span>
                          </td>

                          {/* Actions */}
                          <td
                            className="py-3 px-4 text-center"
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              {/* Preview Eye */}
                              <button
                                type="button"
                                onClick={() => handleOpenPreviewFg(item)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-orange-50 text-slate-500 hover:text-orange-600 transition-colors cursor-pointer"
                                title="Preview Details, BOM & Audit Trail"
                              >
                                <Eye size={13} />
                              </button>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => handleOpenEditFg(item)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                title="Edit Design Drawing Specifications & BOM"
                              >
                                <Edit2 size={13} />
                              </button>

                              {/* New Revision */}
                              <button
                                type="button"
                                onClick={() => handleOpenRevisionFg(item)}
                                className="p-1.5 rounded-lg border border-purple-200 hover:bg-purple-50 text-purple-600 transition-colors cursor-pointer"
                                title="Branch New Revision (Keep Current, Clone BOM)"
                              >
                                <GitBranch size={13} />
                              </button>

                              {/* Toggle Active */}
                              <button
                                type="button"
                                onClick={() => handleToggleFgActive(item)}
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${item.isActive
                                  ? 'border-slate-200 hover:bg-red-50 text-slate-400 hover:text-red-600'
                                  : 'border-emerald-200 hover:bg-emerald-50 text-emerald-600'
                                  }`}
                                title={item.isActive ? 'Deactivate Design Drawing' : 'Activate Design Drawing'}
                              >
                                {item.isActive ? <Lock size={13} /> : <CheckCircle2 size={13} />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={fgPage}
              pageSize={fgPageSize}
              total={fgTotalCount}
              onPageChange={setFgPage}
              onPageSizeChange={(nextSize) => {
                setFgPageSize(nextSize);
                setFgPage(1);
              }}
              isFetching={isFgFetching}
              itemLabel="components"
            />
          </div>
        </div>
      )}

      {/* SUB-TAB: CUSTOM CATEGORY MASTER */}
      {currentSubTab === 'categories' && (
        <DesignComponentCategorySubTab onToast={showToast} />
      )}

      {/* SUB-TAB 3: BELONGS TO */}
      {currentSubTab === 'belongs-to' && (
        <div className="space-y-4">
          {/* Dedicated In-Line Table Action Toolbar (Search on Left, Add New & Reset on Right) */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {/* Left: Dedicated In-Line Search Bar */}
            <div className="relative flex-1 min-w-[260px] max-w-lg">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search Belongs To by name, description..."
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium transition-all"
              />
              {categorySearch && (
                <button
                  type="button"
                  onClick={() => setCategorySearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Right: Reset Filters + Add Belongs To Button */}
            <div className="flex items-center gap-2 shrink-0">
              {hasActiveCategoryFilters && (
                <button
                  type="button"
                  onClick={handleResetCategoryFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-all cursor-pointer shadow-2xs"
                  title="Reset all active column filters and search"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenCreateCategory}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-all"
              >
                <Plus size={14} />
                <span>Add Belongs To</span>
              </button>
            </div>
          </div>

          {/* Belongs To Table with Column-Based Excel Filters */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                  <tr>
                    {/* Non-Filter Header: Row Serial Number */}
                    <th className="py-3 px-4 w-12 text-center">#</th>

                    {/* Excel Filter: Belongs To Name */}
                    <th className="py-3 px-4 min-w-[280px]">
                      <ExcelColumnFilter
                        title="Belongs To Name *"
                        columnKey="name"
                        distinctValues={distinctCategoryNames}
                        selectedValues={categoryExcelFilters.name}
                        onFilterChange={(selected) => setCategoryExcelFilters((prev) => ({ ...prev, name: selected }))}
                        currentSortField={categorySortField}
                        currentSortDirection={categorySortDirection}
                        onSortChange={handleCategorySortChange}
                      />
                    </th>

                    {/* Non-Filter Header: Description */}
                    <th className="py-3 px-4 min-w-[320px]">Description</th>

                    {/* Excel Filter: Status */}
                    <th className="py-3 px-4 text-center min-w-[120px]">
                      <ExcelColumnFilter
                        title="Status"
                        columnKey="status"
                        distinctValues={distinctCategoryStatuses}
                        selectedValues={categoryExcelFilters.status}
                        onFilterChange={(selected) => setCategoryExcelFilters((prev) => ({ ...prev, status: selected }))}
                        currentSortField={categorySortField}
                        currentSortDirection={categorySortDirection}
                        onSortChange={handleCategorySortChange}
                        align="right"
                      />
                    </th>

                    {/* Non-Filter Header: Actions */}
                    <th className="py-3 px-4 text-center min-w-[110px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isCategoriesLoading ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        Loading Categories...
                      </td>
                    </tr>
                  ) : filteredAndSortedCategories.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                          <Tag size={32} className="text-slate-300" />
                          <span className="text-xs font-semibold text-slate-600">
                            {hasActiveCategoryFilters ? 'No categories match your filters' : 'No Categories found'}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {hasActiveCategoryFilters
                              ? 'Try clearing column filters or search term'
                              : 'Click "Add Category" to create your first design category.'}
                          </span>
                          {hasActiveCategoryFilters && (
                            <button
                              type="button"
                              onClick={handleResetCategoryFilters}
                              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 transition-all cursor-pointer shadow-xs"
                            >
                              <RotateCcw size={13} />
                              <span>Reset All Filters</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredAndSortedCategories.map((cat: any, idx: number) => {
                      const isActive = cat.isActive !== false;
                      return (
                        <tr key={cat.id || idx} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>

                          {/* Category Name (Clickable Identifier) */}
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setPreviewCategory(cat)}
                              className="font-extrabold text-slate-900 hover:text-orange-600 transition-colors text-left cursor-pointer group block"
                              title="Click to view details & audit trail"
                            >
                              <span className="underline decoration-slate-300 group-hover:decoration-orange-500 underline-offset-2">
                                {cat.name}
                              </span>
                            </button>
                          </td>

                          {/* Description */}
                          <td className="py-3 px-4 text-slate-600 max-w-md truncate" title={cat.description}>
                            {cat.description || '—'}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                                }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`}
                              />
                              <span>{isActive ? 'Active' : 'Inactive'}</span>
                            </span>
                          </td>

                          {/* Actions */}
                          <td
                            className="py-3 px-4 text-center"
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              {/* Preview Eye */}
                              <button
                                type="button"
                                onClick={() => setPreviewCategory(cat)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-orange-50 text-slate-500 hover:text-orange-600 transition-colors cursor-pointer"
                                title="Preview Details & Audit Trail"
                              >
                                <Eye size={13} />
                              </button>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => handleOpenEditCategory(cat)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                title="Edit Category"
                              >
                                <Edit2 size={13} />
                              </button>

                              {/* Toggle Active */}
                              <button
                                type="button"
                                onClick={() => handleToggleCategoryActive(cat)}
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${isActive
                                  ? 'border-slate-200 hover:bg-red-50 text-slate-400 hover:text-red-600'
                                  : 'border-emerald-200 hover:bg-emerald-50 text-emerald-600'
                                  }`}
                                title={isActive ? 'Deactivate Category' : 'Activate Category'}
                              >
                                {isActive ? <Lock size={13} /> : <CheckCircle2 size={13} />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB: PROJECT SUB-STAGES */}
      {currentSubTab === 'sub-stages' && (
        <div className="space-y-4">
          {/* Dedicated In-Line Table Action Toolbar (Search on Left, Add New & Reset on Right) */}
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {/* Left: Dedicated In-Line Search Bar */}
            <div className="relative flex-1 min-w-[260px] max-w-lg">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search sub-stages by name, description..."
                value={subStageSearch}
                onChange={(e) => setSubStageSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium transition-all"
              />
              {subStageSearch && (
                <button
                  type="button"
                  onClick={() => setSubStageSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Right: Reset Filters + Add Sub-Stage Button */}
            <div className="flex items-center gap-2 shrink-0">
              {hasActiveSubStageFilters && (
                <button
                  type="button"
                  onClick={handleResetSubStageFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-all cursor-pointer shadow-2xs"
                  title="Reset all active column filters and search"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenCreateSubStage}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-all"
              >
                <Plus size={14} />
                <span>Add Sub-Stage</span>
              </button>
            </div>
          </div>

          {/* Sub-Stages Table with Column-Based Excel Filters */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                  <tr>
                    {/* Non-Filter Header: Row Serial Number */}
                    <th className="py-3 px-4 w-12 text-center">#</th>

                    {/* Excel Filter: Sub-Stage Name */}
                    <th className="py-3 px-4 min-w-[280px]">
                      <ExcelColumnFilter
                        title="Sub-Stage Name *"
                        columnKey="name"
                        distinctValues={distinctSubStageNames}
                        selectedValues={subStageExcelFilters.name}
                        onFilterChange={(selected) => setSubStageExcelFilters((prev) => ({ ...prev, name: selected }))}
                        currentSortField={subStageSortField}
                        currentSortDirection={subStageSortDirection}
                        onSortChange={handleSubStageSortChange}
                      />
                    </th>

                    {/* Non-Filter Header: Description */}
                    <th className="py-3 px-4 min-w-[320px]">Description</th>

                    {/* Excel Filter: Status */}
                    <th className="py-3 px-4 text-center min-w-[120px]">
                      <ExcelColumnFilter
                        title="Status"
                        columnKey="status"
                        distinctValues={distinctSubStageStatuses}
                        selectedValues={subStageExcelFilters.status}
                        onFilterChange={(selected) => setSubStageExcelFilters((prev) => ({ ...prev, status: selected }))}
                        currentSortField={subStageSortField}
                        currentSortDirection={subStageSortDirection}
                        onSortChange={handleSubStageSortChange}
                        align="right"
                      />
                    </th>

                    {/* Non-Filter Header: Actions */}
                    <th className="py-3 px-4 text-center min-w-[110px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isSubStagesLoading ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        Loading Sub-Stages...
                      </td>
                    </tr>
                  ) : filteredAndSortedSubStages.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center">
                        <div className="flex flex-col items-center justify-center text-slate-400 space-y-2">
                          <Workflow size={32} className="text-slate-300" />
                          <span className="text-xs font-semibold text-slate-600">
                            {hasActiveSubStageFilters ? 'No sub-stages match your filters' : 'No Sub-Stages found'}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {hasActiveSubStageFilters
                              ? 'Try clearing column filters or search term'
                              : 'Click "Add Sub-Stage" to create your first project sub-stage.'}
                          </span>
                          {hasActiveSubStageFilters && (
                            <button
                              type="button"
                              onClick={handleResetSubStageFilters}
                              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-orange-500 hover:bg-orange-600 transition-all cursor-pointer shadow-xs"
                            >
                              <RotateCcw size={13} />
                              <span>Reset All Filters</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredAndSortedSubStages.map((s: any, idx: number) => {
                      const isActive = s.isActive !== false;
                      const displayName = s.name || s.subStageName || 'Unnamed Sub-Stage';
                      return (
                        <tr key={s.id || idx} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 text-center font-mono text-slate-400">{idx + 1}</td>

                          {/* Sub-Stage Name (Clickable Identifier) */}
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setPreviewSubStage(s)}
                              className="font-extrabold text-slate-900 hover:text-orange-600 transition-colors text-left cursor-pointer group block"
                              title="Click to view details & audit trail"
                            >
                              <span className="underline decoration-slate-300 group-hover:decoration-orange-500 underline-offset-2">
                                {displayName}
                              </span>
                            </button>
                          </td>

                          {/* Description */}
                          <td className="py-3 px-4 text-slate-600 max-w-md truncate" title={s.description}>
                            {s.description || <span className="text-slate-300 italic">—</span>}
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${isActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                                }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'
                                  }`}
                              />
                              <span>{isActive ? 'Active' : 'Inactive'}</span>
                            </span>
                          </td>

                          {/* Actions */}
                          <td
                            className="py-3 px-4 text-center"
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              {/* Preview */}
                              <button
                                type="button"
                                onClick={() => setPreviewSubStage(s)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-orange-50 text-slate-500 hover:text-orange-600 transition-colors cursor-pointer"
                                title="Preview Details & Audit Trail"
                              >
                                <Eye size={13} />
                              </button>

                              {/* Edit */}
                              <button
                                type="button"
                                onClick={() => handleOpenEditSubStage(s)}
                                className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                                title="Edit Sub-Stage"
                              >
                                <Edit2 size={13} />
                              </button>

                              {/* Toggle Active */}
                              <button
                                type="button"
                                onClick={() => handleToggleSubStageActive(s)}
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${isActive
                                  ? 'border-slate-200 hover:bg-red-50 text-slate-400 hover:text-red-600'
                                  : 'border-emerald-200 hover:bg-emerald-50 text-emerald-600'
                                  }`}
                                title={isActive ? 'Deactivate Sub-Stage' : 'Activate Sub-Stage'}
                              >
                                {isActive ? <Lock size={13} /> : <CheckCircle2 size={13} />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: SETTINGS & GOVERNANCE */}
      {currentSubTab === 'settings' && (
        <ModuleGovernanceSettings
          moduleKey={governanceModuleKey}
          moduleTitle={disciplineLabel}
          basePath={`${routeBase}/masters/settings`}
          activeSubTab={resolvedSettingsSubTab}
        />
      )}

      {/* SUB-TAB 6: DESIGN TEAM (Standalone Design Team Master matching Production Masters) */}
      {currentSubTab === 'team' && <DesignTeamSubTab />}


      {/* ADD / EDIT / REVISION COMPONENT MODAL */}
      {fgModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-[96vw] xl:max-w-[1600px] 2xl:max-w-[1760px] max-h-[95vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Boxes size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    {fgModal.mode === 'CREATE'
                      ? 'Add New Component'
                      : fgModal.mode === 'REVISION'
                        ? `Create New Revision — ${fgForm.name}`
                        : `Edit Component — ${fgForm.name}`}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase font-mono">
                      {fgForm.classification.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {fgModal.mode === 'REVISION'
                        ? 'Clones specifications and BOM into a new revision version'
                        : 'Configure item classification, attached BOM materials, drawings, and photos'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFgModal(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Form Body (2-Column Master Layout) */}
            <form onSubmit={handleSaveFg} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 pb-44">
                {fgFormError && (
                  <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{fgFormError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* LEFT COLUMN: Item Details, Storage & Inventory, Drawings & Photos */}
                  <div className="lg:col-span-5 space-y-5">
                    {/* CARD 1: ITEM DETAILS */}
                    <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3.5">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                        <div className="w-1.5 h-4 bg-orange-500 rounded-full" />
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                          Item Details
                        </h4>
                      </div>

                      {/* Classification, Category & Revision */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* 3 Fixed Classifications */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-800 mb-1">
                            Classification *
                          </label>
                          <SmartSelect
                            value={fgForm.classification}
                            onChange={(e) =>
                              setFgForm({
                                ...fgForm,
                                classification: e.target.value as 'COMPONENT' | 'SUB_ASSEMBLY' | 'ASSEMBLY'
                              })
                            }
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-orange-500"
                          >
                            <option value="COMPONENT">Component</option>
                            <option value="SUB_ASSEMBLY">Sub-Assembly</option>
                            <option value="ASSEMBLY">Assembly</option>
                          </SmartSelect>
                        </div>

                        {/* Category (Compulsory — Live from Design Category Master) */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-800 mb-1">
                            Category<span className="text-red-500 font-bold ml-0.5">*</span>
                          </label>
                          <SmartSelect
                            required
                            value={fgForm.categoryName}
                            onChange={(e) => {
                              setFgForm({
                                ...fgForm,
                                categoryCode: e.target.value,
                                categoryName: e.target.value
                              });
                            }}
                            className={`w-full px-2.5 py-2 bg-slate-50 border rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-orange-500 truncate ${
                              !fgForm.categoryName ? 'border-slate-200 border-l-2 border-l-red-400' : 'border-slate-200'
                            }`}
                          >
                            <option value="">
                              {activeComponentCategories.length === 0
                                ? 'No categories yet — add in Masters > Category'
                                : 'Select Category...'}
                            </option>
                            {fgForm.categoryName &&
                              !activeComponentCategories.some(
                                (c: any) => c.name.toLowerCase() === fgForm.categoryName.toLowerCase()
                              ) && (
                                <option value={fgForm.categoryName}>{fgForm.categoryName}</option>
                              )}
                            {activeComponentCategories.map((cat: any) => (
                              <option key={cat.id || cat.name} value={cat.name}>
                                {cat.name}
                              </option>
                            ))}
                          </SmartSelect>
                        </div>

                        {/* Revision */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-800 mb-1">
                            Revision *
                          </label>
                          <input
                            type="text"
                            value={fgForm.revision}
                            onChange={(e) => setFgForm({ ...fgForm, revision: e.target.value })}
                            placeholder="e.g. Rev 1.0"
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500"
                            required
                          />
                        </div>
                      </div>

                      {/* Series (Multiple Allowed) */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          Series (Multiple Allowed)
                        </label>
                        <SmartSelect
                          value=""
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            if (!val) return;
                            setFgForm((prev) => ({
                              ...prev,
                              series: prev.series.some((s) => s.toLowerCase() === val.toLowerCase())
                                ? prev.series
                                : [...prev.series, val]
                            }));
                          }}
                          searchPlaceholder="Search & add Series..."
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-orange-500"
                        >
                          <option value="">+ Add Series...</option>
                          {DESIGN_SERIES_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </SmartSelect>
                        {fgForm.series.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            {fgForm.series.map((tag) => (
                              <span
                                key={tag}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 text-orange-700 border border-orange-200 text-[11px] font-bold"
                              >
                                <span>{tag}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFgForm((prev) => ({
                                      ...prev,
                                      series: prev.series.filter((s) => s !== tag)
                                    }))
                                  }
                                  className="text-orange-500 hover:text-red-600 cursor-pointer"
                                  title="Remove"
                                >
                                  <X size={11} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Item Name */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          Item Name *
                        </label>
                        <input
                          type="text"
                          value={fgForm.name}
                          onChange={(e) => setFgForm({ ...fgForm, name: e.target.value })}
                          disabled={fgModal.mode === 'REVISION'}
                          placeholder="e.g. RRO420-01-02-00-01"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500 disabled:opacity-75 disabled:bg-slate-100"
                          required
                        />
                        {fgModal.mode === 'REVISION' && (
                          <span className="text-[10px] text-purple-600 mt-1 block">
                            Item name is locked during revision creation.
                          </span>
                        )}
                      </div>

                      {/* Description */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          Description
                        </label>
                        <textarea
                          rows={2}
                          value={fgForm.description}
                          onChange={(e) => setFgForm({ ...fgForm, description: e.target.value })}
                          placeholder="e.g. TROLLEY SHAFT MACHINED - CNC turned and precision ground main spindle shaft..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                        />
                      </div>

                      {/* Make / Brand / Manufacturer */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-800 mb-1">
                          Make / Brand / Manufacturer
                        </label>
                        <input
                          type="text"
                          value={fgForm.make}
                          onChange={(e) => setFgForm({ ...fgForm, make: e.target.value })}
                          placeholder="e.g. In-House / Machine House, Siemens, THK, Festo, Misumi"
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                        />
                      </div>

                      {/* Mandatory ECN / Revision Change Notes Panel (shown on REVISION or when Revision changes in EDIT) */}
                      {(fgModal.mode === 'REVISION' ||
                        (fgModal.mode === 'EDIT' &&
                          fgForm.revision.trim().toLowerCase() !==
                          String(fgModal.item?.revision || '').trim().toLowerCase())) && (
                          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-300 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                                <GitBranch size={13} className="text-orange-600" />
                                <span>Engineering Change Notice (ECN)</span>
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-white border border-amber-200 text-[10px] font-mono font-bold text-orange-700">
                                Auto ECN-{new Date().getFullYear()}-XXXX
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                  Change Category
                                </label>
                                <SmartSelect
                                  value={fgEcnForm.changeCategory}
                                  onChange={(e) =>
                                    setFgEcnForm((prev) => ({ ...prev, changeCategory: e.target.value }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                                >
                                  <option value="DIMENSIONAL_CHANGE">Dimensional / Tolerance</option>
                                  <option value="MATERIAL_CHANGE">Material / Make Change</option>
                                  <option value="BOM_UPDATE">BOM Update</option>
                                  <option value="CUSTOMER_REQUEST">Customer Request</option>
                                  <option value="MANUFACTURABILITY_DFM">DFM / Manufacturing</option>
                                  <option value="COST_OPTIMIZATION">Cost Optimization</option>
                                  <option value="DEFECT_CORRECTION">Defect / QC Correction</option>
                                </SmartSelect>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-700 mb-1">
                                  Stock / Shopfloor Impact
                                </label>
                                <SmartSelect
                                  value={fgEcnForm.impactScope}
                                  onChange={(e) =>
                                    setFgEcnForm((prev) => ({ ...prev, impactScope: e.target.value }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900"
                                >
                                  <option value="INTERCHANGEABLE">Interchangeable (Use Existing Stock)</option>
                                  <option value="DRAWING_ONLY">Drawing Update Only</option>
                                  <option value="STOCK_REWORK">Rework Existing Stock</option>
                                  <option value="NEW_PROCUREMENT">Scrap Old &amp; Procure New</option>
                                </SmartSelect>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-800 mb-1">
                                Revision Change Notes *
                              </label>
                              <textarea
                                rows={2}
                                required
                                value={fgEcnForm.revisionChangeNotes}
                                onChange={(e) =>
                                  setFgEcnForm((prev) => ({
                                    ...prev,
                                    revisionChangeNotes: e.target.value
                                  }))
                                }
                                placeholder="Describe what changed in this revision and why..."
                                className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                    </div>

                    {/* CARD 2: UNITS & TAX CLASSIFICATION */}
                    <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3.5">
                      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                        <div className="w-1.5 h-4 bg-sky-500 rounded-full" />
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                          Unit &amp; Tax Classification
                        </h4>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {/* Primary Unit (UOM) */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-800 mb-1">
                            Primary Unit *
                          </label>
                          <input
                            type="text"
                            value={fgForm.uom}
                            onChange={(e) => setFgForm({ ...fgForm, uom: e.target.value })}
                            placeholder="e.g. NOS, Set, Kg"
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500 uppercase"
                            required
                          />
                        </div>

                        {/* HSN Code */}
                        <div>
                          <label className="block text-[11px] font-bold text-slate-800 mb-1">
                            HSN / SAC Code
                          </label>
                          <input
                            type="text"
                            value={fgForm.hsnCode}
                            onChange={(e) => setFgForm({ ...fgForm, hsnCode: e.target.value })}
                            placeholder="e.g. 8479, 84381010"
                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:border-orange-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* CARD 3: DRAWINGS & PHOTOS */}
                    <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3.5">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <div className="w-1.5 h-4 bg-emerald-500 rounded-full" />
                          <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                            Drawings &amp; Photos
                          </h4>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">PDF / Images</span>
                      </div>

                      {/* Photos Upload Section */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                            <ImageIcon size={13} className="text-orange-500" />
                            <span>Photos</span>
                          </label>
                          <span className="text-[10px] text-slate-400">JPG, PNG</span>
                        </div>

                        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                          {/* Existing Photos */}
                          {fgForm.photos.map((pUrl, pIdx) => (
                            <div key={`existing-${pIdx}`} className="relative group aspect-square rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                              <img src={pUrl} alt={`Photo ${pIdx + 1}`} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => handleRemoveExistingFgPhoto(pIdx)}
                                className="absolute top-1 right-1 w-5 h-5 rounded-md bg-black/60 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                                title="Remove photo"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}

                          {/* New Photo Previews */}
                          {fgPhotoPreviews.map((pUrl, nIdx) => (
                            <div key={`new-${nIdx}`} className="relative group aspect-square rounded-xl border-2 border-orange-400 bg-orange-50/20 overflow-hidden">
                              <img src={pUrl} alt={`New Photo ${nIdx + 1}`} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => handleRemoveNewFgPhoto(nIdx)}
                                className="absolute top-1 right-1 w-5 h-5 rounded-md bg-black/60 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                                title="Remove photo"
                              >
                                <X size={10} />
                              </button>
                            </div>
                          ))}

                          {/* Add Photos Button */}
                          <label className="aspect-square flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-orange-500 rounded-xl bg-slate-50 hover:bg-orange-50/20 transition-all cursor-pointer group text-center p-2">
                            <Upload size={14} className="text-slate-400 group-hover:text-orange-500 mb-1" />
                            <span className="text-[10px] font-bold text-slate-600 group-hover:text-orange-600">
                              + Photos
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={handleFgPhotoFileChange}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>

                      {/* PDF Technical Drawing / Datasheet Section */}
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <label className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                          <FileText size={13} className="text-red-500" />
                          <span>Technical Drawing / Spec Sheet (PDF)</span>
                        </label>

                        {(fgSelectedPdfFile || fgForm.pdfUrl) ? (
                          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                                <FileText size={16} />
                              </div>
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-slate-900 truncate block">
                                  {fgSelectedPdfFile ? fgSelectedPdfFile.name : (fgForm.pdfName || 'Drawing.pdf')}
                                </span>
                                {fgSelectedPdfFile ? (
                                  <span className="text-[10px] font-semibold text-orange-600 block">
                                    Ready to upload ({(fgSelectedPdfFile.size / 1024).toFixed(0)} KB)
                                  </span>
                                ) : (
                                  <a
                                    href={fgForm.pdfUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[10px] text-sky-600 hover:text-sky-800 font-semibold underline flex items-center gap-0.5"
                                  >
                                    View Current PDF
                                    <ExternalLink size={9} />
                                  </a>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <label className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 text-[10px] font-bold cursor-pointer">
                                Replace
                                <input
                                  type="file"
                                  accept=".pdf,application/pdf"
                                  onChange={handleFgPdfFileChange}
                                  className="hidden"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={handleRemoveFgPdf}
                                className="p-1 rounded-lg border border-slate-200 hover:bg-red-50 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                                title="Remove PDF"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label className="flex items-center justify-between p-3 border-2 border-dashed border-slate-300 hover:border-orange-500 rounded-xl bg-slate-50 hover:bg-orange-50/20 transition-all cursor-pointer group">
                            <div className="flex items-center gap-2.5">
                              <Upload size={14} className="text-slate-400 group-hover:text-orange-500" />
                              <span className="text-xs font-bold text-slate-700 group-hover:text-orange-600">
                                Choose files to attach (PDF)
                              </span>
                            </div>
                            <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 text-[10px] font-bold">
                              Select PDF
                            </span>
                            <input
                              type="file"
                              accept=".pdf,application/pdf"
                              onChange={handleFgPdfFileChange}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: FAST SEARCHABLE BILL OF MATERIALS (BOM) EDITOR */}
                  <div className="lg:col-span-7 space-y-4">
                    <FgBomEditorPanel
                      parentDrawingName={fgForm.name}
                      bomItems={fgForm.bomItems}
                      rmItems={rmItems}
                      fgItems={catalogFgItems}
                      isCatalogLoading={isFgCatalogLoading || isFgCatalogFetching}
                      onAddBomItem={handleAddBomItem}
                      onRemoveBomItem={handleRemoveBomItem}
                      onUpdateBomItem={handleUpdateBomItem}
                      onBulkApplyBomItems={handleBulkApplyBomItems}
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setFgModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingFg || isUpdatingFg || isCreatingFgRevision || isUploadingFgMedia}
                  className="inline-flex items-center gap-1.5 px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-md cursor-pointer transition-all disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>
                    {isUploadingFgMedia
                      ? 'Uploading media to S3...'
                      : isCreatingFg
                        ? 'Saving Design Drawing...'
                        : isCreatingFgRevision
                          ? 'Branching Revision...'
                          : fgModal.mode === 'REVISION'
                            ? 'Create Revision'
                            : fgModal.mode === 'EDIT'
                              ? 'Update Design Drawing'
                              : 'Save Design Drawing'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FG PREVIEW DOSSIER MODAL WITH FULL AUDIT TRAIL & BOM BREAKDOWN & COSTING WORKBENCH */}
      {previewFgItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-3 md:p-4 overflow-y-auto">
          <div className="w-full max-w-[96vw] xl:max-w-[1600px] 2xl:max-w-[1760px] max-h-[94vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-700 border border-purple-300/40 flex items-center justify-center shrink-0">
                  <Boxes size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold tracking-tight text-slate-900 truncate">
                      {previewFgItem.name}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase font-mono">
                      {previewFgItem.classification}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-300">
                      {previewFgItem.revision || 'Rev 1.0'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 font-medium">
                    <span>Drawing Code: {previewFgItem.code || (previewFgItem.id ? previewFgItem.id.slice(0, 8) : 'DD-001')}</span>
                    <span>•</span>
                    <span>Category: {previewFgItem.categoryName || previewFgItem.categoryCode || 'Design Drawing'}</span>
                  </div>
                </div>
              </div>

              {/* Header Action Buttons */}
              <div className="flex items-center gap-2 shrink-0">
                {/* Export Excel Button */}
                <button
                  type="button"
                  onClick={handleExportBomExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer"
                  title="Export BOM Breakdown & Costing to CSV/Excel"
                >
                  <FileSpreadsheet size={13} />
                  <span className="hidden sm:inline">Export Excel</span>
                </button>

                {/* Download Full BOM PDF Button */}
                <button
                  type="button"
                  onClick={() => {
                    if (previewFgItem.pdfUrl) {
                      window.open(previewFgItem.pdfUrl, '_blank');
                    } else {
                      handlePrintBomPdf();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors cursor-pointer"
                  title="Download or Print Multi-Level Engineering BOM"
                >
                  <Download size={13} />
                  <span className="hidden sm:inline">Download Full BOM PDF</span>
                </button>

                {/* Branch Revision */}
                <button
                  type="button"
                  onClick={() => {
                    const it = previewFgItem;
                    setPreviewFgItem(null);
                    handleOpenRevisionFg(it);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer"
                  title="Create a new revision based on this item"
                >
                  <GitBranch size={13} />
                  <span className="hidden md:inline">New Revision</span>
                </button>

                {/* Edit */}
                <button
                  type="button"
                  onClick={() => {
                    const it = previewFgItem;
                    setPreviewFgItem(null);
                    handleOpenEditFg(it);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                >
                  <Edit2 size={13} className="text-slate-500" />
                  <span>Edit</span>
                </button>

                {/* Close */}
                <button
                  type="button"
                  onClick={() => setPreviewFgItem(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Dossier Navigation: Modern Button-Type Pill Tabs */}
            <div className="bg-slate-50 border-b border-slate-200 px-5 sm:px-6 py-2.5 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveFgPreviewTab('details')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeFgPreviewTab === 'details'
                  ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
              >
                <Info size={14} />
                <span>Basic Details</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveFgPreviewTab('bom')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeFgPreviewTab === 'bom'
                  ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
              >
                <Layers size={14} />
                <span>BOM Breakdown &amp; Costing</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${activeFgPreviewTab === 'bom'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                >
                  {multiLevelBomData.consolidated.length} Items
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveFgPreviewTab('ecn')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${activeFgPreviewTab === 'ecn'
                  ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
              >
                <GitBranch size={14} />
                <span>Revision &amp; ECN History</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* TAB 3: REVISION & ECN HISTORY */}
              {activeFgPreviewTab === 'ecn' && (
                <FgEcnHistoryTab
                  item={previewFgItem}
                  onSelectRevision={(rev) => setPreviewFgItem(rev)}
                />
              )}

              {/* TAB 1: BASIC DETAILS */}
              {activeFgPreviewTab === 'details' && (
                <div className="space-y-5 animate-in fade-in duration-150">
                  {/* Key Attributes Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Classification</span>
                      <span className="text-xs font-bold text-slate-900 block mt-1 uppercase">
                        {previewFgItem.classification}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Revision</span>
                      <span className="text-xs font-bold font-mono text-slate-900 block mt-1">
                        {previewFgItem.revision || 'Rev 1.0'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Make / Brand</span>
                      <span className="text-xs font-bold text-slate-900 block mt-1">
                        {previewFgItem.make || '—'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Primary Unit (UOM)</span>
                      <span className="text-xs font-bold font-mono text-slate-900 block mt-1">
                        {previewFgItem.uom || 'NOS'}
                      </span>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">HSN / SAC</span>
                      <span className="text-xs font-bold font-mono text-slate-900 block mt-1">
                        {previewFgItem.hsnCode || '8479'}
                      </span>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                      <Layers size={14} className="text-orange-500" />
                      <span>Description &amp; Specifications</span>
                    </span>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {previewFgItem.description || 'No detailed specifications recorded for this Design Drawing.'}
                    </p>
                  </div>

                  {/* Attached Bill of Materials (BOM) Quick Summary */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                        <Layers size={14} className="text-purple-600" />
                        <span>Attached Direct BOM Line Items</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveFgPreviewTab('bom')}
                        className="text-xs font-bold text-orange-600 hover:text-orange-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>View Full Breakdown &amp; Costing</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>

                    {(!previewFgItem.bomItems || previewFgItem.bomItems.length === 0) ? (
                      <div className="py-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                        No BOM child materials attached to this item.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                            <tr>
                              <th className="py-2.5 px-3 w-10 text-center">#</th>
                              <th className="py-2.5 px-3 min-w-[200px]">Item Name</th>
                              <th className="py-2.5 px-3 min-w-[120px]">Classification</th>
                              <th className="py-2.5 px-3 min-w-[160px]">Category</th>
                              <th className="py-2.5 px-3 min-w-[100px]">Make</th>
                              <th className="py-2.5 px-3 text-right min-w-[75px]">Quantity</th>
                              <th className="py-2.5 px-3 text-center min-w-[65px]">UOM</th>
                              <th className="py-2.5 px-3 min-w-[160px]">Notes</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {previewFgItem.bomItems.map((bItem: any, bIdx: number) => {
                              const matchedChild = catalogFgItems.find(
                                (f: any) =>
                                  (bItem.itemId && (f.id === bItem.itemId || f._id === bItem.itemId)) ||
                                  f.name?.toLowerCase().trim() === bItem.itemName?.toLowerCase().trim()
                              );
                              const rawClass = String(matchedChild?.classification || 'COMPONENT').toUpperCase();
                              const classLabel =
                                rawClass === 'ASSEMBLY'
                                  ? 'Assembly'
                                  : rawClass === 'SUB_ASSEMBLY' || rawClass === 'SUB-ASSEMBLY'
                                  ? 'Sub-Assembly'
                                  : 'Component';
                              const classBadge =
                                rawClass === 'ASSEMBLY'
                                  ? 'bg-orange-50 text-orange-700 border-orange-200'
                                  : rawClass === 'SUB_ASSEMBLY' || rawClass === 'SUB-ASSEMBLY'
                                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                                  : 'bg-indigo-50 text-indigo-700 border-indigo-200';
                              const categoryLabel =
                                matchedChild?.categoryName || matchedChild?.categoryCode || '—';
                              const makeLabel = matchedChild?.make || '—';

                              return (
                                <tr key={bIdx} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="py-2.5 px-3 text-center font-mono text-slate-400">{bIdx + 1}</td>
                                  <td className="py-2.5 px-3 font-bold text-slate-900">
                                    {bItem.itemName}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[9px] font-bold font-mono uppercase border ${classBadge}`}
                                    >
                                      {classLabel}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700 font-medium">
                                    {categoryLabel}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-slate-700 font-semibold">
                                    {makeLabel}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                    {bItem.quantity}
                                  </td>
                                  <td className="py-2.5 px-3 text-center font-mono text-slate-700">
                                    {bItem.uom || matchedChild?.uom || 'NOS'}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                                    {bItem.description || matchedChild?.description || '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Photos Gallery Preview (if photos exist) */}
                  {(() => {
                    const photosList: string[] = Array.isArray(previewFgItem.photos) && previewFgItem.photos.length > 0
                      ? previewFgItem.photos
                      : (previewFgItem.photoUrl ? [previewFgItem.photoUrl] : []);

                    if (photosList.length === 0) return null;

                    return (
                      <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-2xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                            <ImageIcon size={14} className="text-orange-500" />
                            <span>Item Photos &amp; Visuals ({photosList.length})</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">Click any image to enlarge</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {photosList.map((pUrl, pIdx) => (
                            <div
                              key={pIdx}
                              onClick={() =>
                                setPhotoViewerModal({
                                  isOpen: true,
                                  url: pUrl,
                                  title: `${previewFgItem.name} — Photo ${pIdx + 1}`
                                })
                              }
                              className="group relative aspect-square rounded-xl border border-slate-200 bg-slate-100 overflow-hidden cursor-pointer shadow-2xs hover:shadow-md transition-all hover:border-orange-400"
                            >
                              <img
                                src={pUrl}
                                alt={`${previewFgItem.name} photo ${pIdx + 1}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                                <ZoomIn size={20} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* PDF Technical Datasheet / Drawing Document (if PDF exists) */}
                  {previewFgItem.pdfUrl && (
                    <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-2xs">
                      <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                        <FileText size={14} className="text-red-500" />
                        <span>Technical Drawing &amp; Specification Document</span>
                      </span>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center shrink-0">
                            <FileText size={20} />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-slate-900 block truncate">
                              {previewFgItem.pdfName || `${previewFgItem.name}_Drawing.pdf`}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                              PDF Technical Drawing • Stored in S3 Documents
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                          {/* See PDF Button */}
                          <a
                            href={previewFgItem.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 text-xs font-bold shadow-2xs transition-colors"
                          >
                            <ExternalLink size={13} className="text-slate-500" />
                            <span>See PDF</span>
                          </a>

                          {/* Download PDF Button */}
                          <a
                            href={previewFgItem.pdfUrl}
                            download={previewFgItem.pdfName || `${previewFgItem.name}_Drawing.pdf`}
                            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs transition-colors"
                          >
                            <Download size={13} />
                            <span>Download PDF</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Item Lifecycle Status */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700">Item Lifecycle Status</span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${previewFgItem.isActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${previewFgItem.isActive ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                      />
                      <span>{previewFgItem.isActive ? 'Active Design' : 'Deactivated'}</span>
                    </span>
                  </div>

                  {/* Record Audit & Universal Action Tracking Trail */}
                  <div className="pt-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-orange-500" />
                      <span>Audit Trail &amp; Record History</span>
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Created By Card */}
                      <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs">
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                            <UserCheck size={16} />
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              Created By
                            </span>
                            <span className="text-xs font-bold text-slate-900 block mt-0.5">
                              {previewFgItem.createdByName || 'System Provisioned'}
                            </span>
                            {previewFgItem.createdById && (
                              <span className="text-[10px] font-mono text-slate-400 block">
                                User ID: {previewFgItem.createdById.slice(0, 8)}...
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                            <Clock size={11} className="text-slate-400" />
                            Created At
                          </span>
                          <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                            {previewFgItem.createdAt
                              ? new Date(previewFgItem.createdAt).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short'
                              })
                              : '—'}
                          </span>
                        </div>
                      </div>

                      {/* Last Updated By Card */}
                      <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs">
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                            <UserCheck size={16} />
                          </div>
                          <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              Last Updated By
                            </span>
                            <span className="text-xs font-bold text-slate-900 block mt-0.5">
                              {previewFgItem.updatedByName || previewFgItem.createdByName || 'System Provisioned'}
                            </span>
                            {previewFgItem.updatedById && (
                              <span className="text-[10px] font-mono text-slate-400 block">
                                User ID: {previewFgItem.updatedById.slice(0, 8)}...
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                            <Clock size={11} className="text-slate-400" />
                            Updated At
                          </span>
                          <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                            {previewFgItem.updatedAt
                              ? new Date(previewFgItem.updatedAt).toLocaleString('en-IN', {
                                dateStyle: 'medium',
                                timeStyle: 'short'
                              })
                              : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: BOM BREAKDOWN & COSTING */}
              {activeFgPreviewTab === 'bom' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  {/* Costing Section Toggle Button (Hidden by default as requested) */}
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowBomCostingSection(!showBomCostingSection)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${showBomCostingSection
                        ? 'bg-orange-500 text-white border-orange-500 shadow-xs'
                        : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200 shadow-2xs'
                        }`}
                    >
                      <Sparkles size={14} className={showBomCostingSection ? 'text-white' : 'text-orange-500'} />
                      <span>{showBomCostingSection ? 'Hide Costing & Price Analytics' : 'Show Costing & Price Analytics'}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${showBomCostingSection ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-800'
                          }`}
                      >
                        Est. ₹{multiLevelBomData.totalCost.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 ${showBomCostingSection ? 'rotate-180 text-white' : 'text-slate-400'}`}
                      />
                    </button>
                  </div>

                  {/* Dynamic Assembly Costing Mode Bar & 5 KPI Cards (Rendered only when toggled open) */}
                  {showBomCostingSection && (
                    <div className="space-y-3.5 animate-in fade-in duration-150">
                      {/* Dynamic Assembly Costing Mode Bar (Components & Sub-Assemblies) */}
                      <div className="p-3.5 sm:p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                            <Sparkles size={14} className="text-orange-500" />
                            <span>Dynamic Assembly Costing Mode</span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {fgCostingMode === 'L2'
                              ? 'Mode 1 (Default): Cost calculated strictly from Level 2 (L2) direct Components & Sub-Assemblies.'
                              : 'Mode 2: Exploded leaf-level Components across the entire assembly tree.'}
                          </p>
                        </div>

                        <div className="inline-flex p-1 bg-white border border-slate-200 rounded-xl shadow-2xs self-start md:self-auto">
                          <button
                            type="button"
                            onClick={() => setFgCostingMode('L2')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${fgCostingMode === 'L2'
                              ? 'bg-orange-500 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                              }`}
                          >
                            1. Direct (L2) Items Costing
                          </button>
                          <button
                            type="button"
                            onClick={() => setFgCostingMode('EXPLODED_COMPONENTS')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${fgCostingMode === 'EXPLODED_COMPONENTS'
                              ? 'bg-orange-500 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                              }`}
                          >
                            2. Exploded (Leaf Components) Costing
                          </button>
                        </div>
                      </div>

                      {/* 5 Summary KPI Chips Grid */}
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        {/* 1: EST. BOM COST */}
                        <div className="p-3.5 rounded-2xl border border-slate-200 bg-white shadow-2xs">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                            Est. BOM Cost
                          </span>
                          <div className="text-xl font-extrabold text-slate-900 mt-1 font-mono">
                            ₹{multiLevelBomData.totalCost.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          <span className="text-[10px] text-slate-500 font-medium block mt-1">
                            Per 1 {previewFgItem.uom || 'Nos'} of Design Drawing
                          </span>
                        </div>

                        {/* 2: PRICE COVERAGE */}
                        <div className="p-3.5 rounded-2xl border border-slate-200 bg-white shadow-2xs">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                              Price Coverage
                            </span>
                            <CheckCircle2 size={13} className="text-emerald-500" />
                          </div>
                          <div className="text-xl font-extrabold text-emerald-600 mt-1 font-mono">
                            {multiLevelBomData.priceCoverage}%
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-1.5 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-1.5 rounded-full transition-all"
                              style={{ width: `${multiLevelBomData.priceCoverage}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-slate-500 font-medium block mt-1">
                            {multiLevelBomData.pricedCount} of {multiLevelBomData.pricedCount + multiLevelBomData.missingCount} parts priced
                          </span>
                        </div>

                        {/* 3: MISSING PRICES */}
                        <div
                          onClick={() => setFgBomPricingFilter('MISSING')}
                          className="p-3.5 rounded-2xl border border-red-200 bg-red-50/40 shadow-2xs cursor-pointer hover:border-red-400 transition-colors"
                          title="Click to filter parts missing prices"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-700">
                              Missing Prices
                            </span>
                            <AlertCircle size={13} className="text-red-500" />
                          </div>
                          <div className="text-xl font-extrabold text-red-600 mt-1 font-mono">
                            {multiLevelBomData.missingCount}
                          </div>
                          <span className="text-[10px] text-red-600 font-bold block mt-1 hover:underline">
                            Filter missing parts →
                          </span>
                        </div>

                        {/* 4: TOTAL PARTS QTY */}
                        <div className="p-3.5 rounded-2xl border border-slate-200 bg-white shadow-2xs">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                            Total Parts Qty
                          </span>
                          <div className="text-xl font-extrabold text-sky-600 mt-1 font-mono">
                            {multiLevelBomData.totalPartsQty}
                          </div>
                          <span className="text-[10px] text-slate-500 font-medium block mt-1">
                            Across all levels
                          </span>
                        </div>

                        {/* 5: COST BY CLASSIFICATION (Components & Sub-Assemblies) */}
                        <div className="p-3.5 rounded-2xl border border-slate-200 bg-white shadow-2xs text-[11px] space-y-1">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                            Cost by Classification
                          </span>
                          <div className="flex justify-between font-mono text-[11px] pt-1">
                            <span className="text-slate-600">Components:</span>
                            <span className="font-bold text-slate-900">₹{multiLevelBomData.componentCost.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between font-mono text-[11px] pt-0.5">
                            <span className="text-slate-600">Sub-Assemblies:</span>
                            <span className="font-bold text-slate-900">₹{multiLevelBomData.subAssemblyCost.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Multi-Level Engineering BOM Breakdown Section */}
                  <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3.5">
                    {/* Top In-Line Table Toolbar (Dedicated Search on Left, View Switcher & Actions on Right) */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      {/* Left: Search Bar & Reset Filters */}
                      <div className="flex items-center gap-2 flex-1 max-w-md">
                        <div className="relative flex-1">
                          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={fgBomSearch}
                            onChange={(e) => setFgBomSearch(e.target.value)}
                            placeholder="Search BOM by item name, description, category..."
                            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-orange-500 focus:outline-hidden"
                          />
                          {fgBomSearch && (
                            <button
                              type="button"
                              onClick={() => setFgBomSearch('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        {hasActiveBomFilters && (
                          <button
                            type="button"
                            onClick={handleResetBomFilters}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors shrink-0 cursor-pointer"
                            title="Reset all search and Excel column filters"
                          >
                            <RotateCcw size={13} />
                            <span>Reset Filters</span>
                          </button>
                        )}
                      </div>

                      {/* Right: View Switcher (Tree View vs Consolidated Table) */}
                      <div className="inline-flex p-1 bg-slate-100 border border-slate-200 rounded-xl self-start md:self-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => setFgBomViewMode('consolidated')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${fgBomViewMode === 'consolidated'
                            ? 'bg-white text-orange-600 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <Layers size={13} />
                          <span>Consolidated Table</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFgBomViewMode('tree')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${fgBomViewMode === 'tree'
                            ? 'bg-white text-orange-600 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                          <GitBranch size={13} />
                          <span>Tree View</span>
                        </button>
                      </div>
                    </div>

                    {/* Filter Category & Pricing Pills */}
                    <div className="space-y-2">
                      {/* Classification Pills (Components & Sub-Assemblies only) */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                          Classification:
                        </span>
                        <button
                          type="button"
                          onClick={() => setFgBomCategoryFilter('ALL')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${fgBomCategoryFilter === 'ALL'
                            ? 'bg-orange-500 text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          All Items ({bomCategoryCounts.ALL})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFgBomCategoryFilter('COMPONENT')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${fgBomCategoryFilter === 'COMPONENT'
                            ? 'bg-indigo-500 text-white shadow-2xs'
                            : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200'
                            }`}
                        >
                          Components ({bomCategoryCounts.COMPONENT})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFgBomCategoryFilter('SUB_ASSEMBLY')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${fgBomCategoryFilter === 'SUB_ASSEMBLY'
                            ? 'bg-purple-500 text-white shadow-2xs'
                            : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200'
                            }`}
                        >
                          Sub-Assemblies ({bomCategoryCounts.SUB_ASSEMBLY})
                        </button>
                      </div>

                      {/* Pricing Status Pills */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                          Pricing Filter:
                        </span>
                        <button
                          type="button"
                          onClick={() => setFgBomPricingFilter('ALL')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${fgBomPricingFilter === 'ALL'
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          All Pricing Status ({multiLevelBomData.consolidated.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFgBomPricingFilter('PRICED')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${fgBomPricingFilter === 'PRICED'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                            }`}
                        >
                          Priced Only ({multiLevelBomData.pricedCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFgBomPricingFilter('MISSING')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${fgBomPricingFilter === 'MISSING'
                            ? 'bg-red-600 text-white'
                            : 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200'
                            }`}
                        >
                          Missing Prices Only ({multiLevelBomData.missingCount})
                        </button>
                      </div>
                    </div>

                    {/* VIEW 1: CONSOLIDATED TABLE WITH EXCEL COLUMN FILTERS */}
                    {fgBomViewMode === 'consolidated' && (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-600">
                            <tr>
                              <th className="py-2.5 px-3 w-10 text-center font-bold text-slate-700 tracking-wider text-[11px]">#</th>

                              {/* Component / Item Name Column with Excel Filter */}
                              <th className="py-2.5 px-3 min-w-[220px]">
                                <ExcelColumnFilter
                                  title="Component / Item Name"
                                  columnKey="name"
                                  distinctValues={distinctBomNames}
                                  selectedValues={bomExcelFilters.name}
                                  onFilterChange={(selected) => setBomExcelFilters((prev) => ({ ...prev, name: selected }))}
                                  currentSortField={bomSortField}
                                  currentSortDirection={bomSortDirection}
                                  onSortChange={(field, direction) => {
                                    setBomSortField(field);
                                    setBomSortDirection(direction);
                                  }}
                                />
                              </th>

                              {/* Category Column with Excel Filter */}
                              <th className="py-2.5 px-3 min-w-[160px]">
                                <ExcelColumnFilter
                                  title="Category"
                                  columnKey="category"
                                  distinctValues={distinctBomCategories}
                                  selectedValues={bomExcelFilters.category}
                                  onFilterChange={(selected) => setBomExcelFilters((prev) => ({ ...prev, category: selected }))}
                                  currentSortField={bomSortField}
                                  currentSortDirection={bomSortDirection}
                                  onSortChange={(field, direction) => {
                                    setBomSortField(field);
                                    setBomSortDirection(direction);
                                  }}
                                />
                              </th>

                              {/* Classification Column with Excel Filter */}
                              <th className="py-2.5 px-3 min-w-[120px]">
                                <ExcelColumnFilter
                                  title="Classification"
                                  columnKey="classification"
                                  distinctValues={distinctBomClassifications}
                                  selectedValues={bomExcelFilters.classification}
                                  onFilterChange={(selected) => setBomExcelFilters((prev) => ({ ...prev, classification: selected }))}
                                />
                              </th>

                              {/* Sub-Assembly Breakdown Column with Excel Filter */}
                              <th className="py-2.5 px-3 min-w-[230px]">
                                <ExcelColumnFilter
                                  title="Sub-Assembly Breakdown"
                                  columnKey="parentUsage"
                                  distinctValues={distinctBomParentUsages}
                                  selectedValues={bomExcelFilters.parentUsage}
                                  onFilterChange={(selected) => setBomExcelFilters((prev) => ({ ...prev, parentUsage: selected }))}
                                />
                              </th>

                              {/* Total Qty (1 FG) Column */}
                              <th className="py-2.5 px-3 text-right min-w-[110px]">
                                <button
                                  type="button"
                                  onClick={() => handleBomSortChange('quantity', bomSortDirection === 'asc' ? 'desc' : 'asc')}
                                  className="inline-flex items-center justify-end gap-1 font-bold text-slate-700 tracking-wider text-[11px] hover:text-slate-900 cursor-pointer ml-auto"
                                  title="Click to sort by total quantity"
                                >
                                  <span>Total Qty (1 Drawing)</span>
                                  <ArrowUp
                                    size={11}
                                    className={`transition-transform ${bomSortField === 'quantity'
                                      ? bomSortDirection === 'desc'
                                        ? 'rotate-180 text-orange-500'
                                        : 'text-orange-500'
                                      : 'text-slate-300'
                                      }`}
                                  />
                                </button>
                              </th>

                              {/* Unit Rate & Vendor Column with Excel Filter */}
                              <th className="py-2.5 px-3 text-right min-w-[150px]">
                                <div className="flex justify-end">
                                  <ExcelColumnFilter
                                    title="Unit Rate & Status"
                                    columnKey="vendorStatus"
                                    distinctValues={distinctBomVendorStatuses}
                                    selectedValues={bomExcelFilters.vendorStatus}
                                    onFilterChange={(selected) => setBomExcelFilters((prev) => ({ ...prev, vendorStatus: selected }))}
                                    currentSortField={bomSortField}
                                    currentSortDirection={bomSortDirection}
                                    onSortChange={(field, direction) => {
                                      setBomSortField(field);
                                      setBomSortDirection(direction);
                                    }}
                                    align="right"
                                  />
                                </div>
                              </th>

                              {/* Extended Cost Column */}
                              <th className="py-2.5 px-3 text-right min-w-[120px]">
                                <button
                                  type="button"
                                  onClick={() => handleBomSortChange('extendedCost', bomSortDirection === 'asc' ? 'desc' : 'asc')}
                                  className="inline-flex items-center justify-end gap-1 font-bold text-slate-700 tracking-wider text-[11px] hover:text-slate-900 cursor-pointer ml-auto"
                                  title="Click to sort by extended cost"
                                >
                                  <span>Extended Cost (₹)</span>
                                  <ArrowUp
                                    size={11}
                                    className={`transition-transform ${bomSortField === 'extendedCost'
                                      ? bomSortDirection === 'desc'
                                        ? 'rotate-180 text-orange-500'
                                        : 'text-orange-500'
                                      : 'text-slate-300'
                                      }`}
                                  />
                                </button>
                              </th>

                              {/* Action Column */}
                              <th className="py-2.5 px-3 text-center min-w-[90px] font-bold text-slate-700 tracking-wider text-[11px]">
                                Action
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredBomParts.length === 0 ? (
                              <tr>
                                <td colSpan={9} className="py-8 text-center text-xs text-slate-400">
                                  No BOM parts match the selected search or filters.
                                </td>
                              </tr>
                            ) : (
                              filteredBomParts.map((part, pIdx) => (
                                <tr key={part.key || pIdx} className="hover:bg-slate-50/70 transition-colors">
                                  <td className="py-2.5 px-3 text-center font-mono text-slate-400">
                                    {pIdx + 1}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="font-bold text-slate-900 leading-tight">
                                      {part.name}
                                    </div>
                                    {part.description && (
                                      <div className="text-[11px] text-slate-500 truncate max-w-xs mt-0.5">
                                        {part.description}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-700">
                                    <div className="font-medium">{part.category || '—'}</div>
                                    {part.make && part.make !== '—' && (
                                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                        Make: <span className="font-semibold text-slate-700">{part.make}</span>
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`px-2 py-0.5 rounded-md text-[9px] font-bold font-mono uppercase border ${part.itemType === 'SUB_ASSEMBLY'
                                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                        }`}
                                    >
                                      {part.itemType === 'SUB_ASSEMBLY' ? 'Sub-Assembly' : 'Component'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="flex flex-col gap-1">
                                      {(part.subAssemblyBreakdown && part.subAssemblyBreakdown.length > 0
                                        ? part.subAssemblyBreakdown
                                        : [
                                            {
                                              level: part.level,
                                              parentName: part.parentName,
                                              pathLabel: part.parentName,
                                              qty: part.quantity,
                                              uom: part.uom
                                            }
                                          ]
                                      ).map((entry, bIdx) => (
                                        <div
                                          key={`${entry.pathLabel}-${bIdx}`}
                                          title={entry.pathLabel}
                                          className="inline-flex items-center justify-between gap-2 px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-100 text-slate-700 border border-slate-200 max-w-[260px]"
                                        >
                                          <span className="truncate">
                                            <span className="font-extrabold text-purple-700">L{entry.level}</span>{' '}
                                            {entry.parentName}
                                          </span>
                                          <span className="font-extrabold text-slate-900 shrink-0">
                                            {Number(entry.qty.toFixed(3))} {entry.uom}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                    {part.quantity} {part.uom}
                                  </td>
                                  <td className="py-2.5 px-3 text-right">
                                    {part.hasRate ? (
                                      <div>
                                        <div className="font-mono font-bold text-slate-900">
                                          ₹{part.unitRate.toFixed(2)}
                                        </div>
                                        <div className="text-[10px] text-slate-400 truncate max-w-[120px] ml-auto">
                                          {part.makeOrVendor}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200">
                                        <AlertCircle size={10} />
                                        <span>No Rate</span>
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                                    ₹{part.extendedCost.toFixed(2)}
                                  </td>
                                  <td className="py-2.5 px-3 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenQuickRate(part)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors cursor-pointer"
                                      title="Update standard cost / rate"
                                    >
                                      <span>+ Price</span>
                                    </button>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* VIEW 2: HIERARCHICAL TREE VIEW */}
                    {fgBomViewMode === 'tree' && (
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                        {multiLevelBomData.tree.length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                              <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 font-mono">
                                Depth: L1 – L{Math.max(1, multiLevelBomData.maxDepth)}
                              </span>
                              <span>Nested Assembly &amp; Sub-Assembly Hierarchy</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setExpandedTreeNodes({})}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 cursor-pointer transition-colors"
                              >
                                Expand All
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const collapsed: Record<string, boolean> = {};
                                  multiLevelBomData.expandableKeys.forEach((k) => {
                                    collapsed[k] = false;
                                  });
                                  setExpandedTreeNodes(collapsed);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 cursor-pointer transition-colors"
                              >
                                Collapse All
                              </button>
                            </div>
                          </div>
                        )}

                        {multiLevelBomData.tree.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-400">
                            No tree nodes to display.
                          </div>
                        ) : (
                          (() => {
                            const depthIndentClasses = [
                              'ml-0',
                              'ml-5 border-l-2 border-l-purple-300',
                              'ml-10 border-l-2 border-l-sky-300',
                              'ml-14 border-l-2 border-l-emerald-300',
                              'ml-20 border-l-2 border-l-amber-300',
                              'ml-24 border-l-2 border-l-slate-300'
                            ];

                            const renderNode = (node: BomLineNode, depth: number = 0) => {
                              const hasChildren = Boolean(node.children && node.children.length > 0);
                              const isExpanded = expandedTreeNodes[node.key] !== false; // default open
                              const indentClass = depthIndentClasses[Math.min(depth, depthIndentClasses.length - 1)];

                              return (
                                <div key={node.key} className="space-y-1">
                                  <div
                                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${indentClass} ${
                                      depth === 0
                                        ? 'bg-white border-slate-200 shadow-2xs'
                                        : 'bg-white/90 border-slate-200'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      {hasChildren ? (
                                        <button
                                          type="button"
                                          onClick={() => toggleTreeNode(node.key)}
                                          className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0"
                                        >
                                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                        </button>
                                      ) : (
                                        <div className="w-5 shrink-0" />
                                      )}

                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border shrink-0 ${
                                          node.itemType === 'ASSEMBLY'
                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                            : node.itemType === 'SUB_ASSEMBLY'
                                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                                              : 'bg-sky-50 text-sky-700 border-sky-200'
                                        }`}
                                      >
                                        L{node.level} •{' '}
                                        {node.itemType === 'ASSEMBLY'
                                          ? 'Assembly'
                                          : node.itemType === 'SUB_ASSEMBLY'
                                            ? 'Sub-Assembly'
                                            : 'Component'}
                                      </span>

                                      <span className="font-bold text-xs text-slate-900 truncate">
                                        {node.name}
                                      </span>

                                      {hasChildren && (
                                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                                          {node.children!.length} {node.children!.length === 1 ? 'child' : 'children'}
                                        </span>
                                      )}

                                      {node.category && (
                                        <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 hidden md:inline truncate max-w-[160px]">
                                          {node.category}
                                        </span>
                                      )}

                                      {node.make && node.make !== '—' && (
                                        <span className="text-[10px] font-mono text-slate-600 hidden lg:inline">
                                          • {node.make}
                                        </span>
                                      )}

                                      {node.description && (
                                        <span className="text-[11px] text-slate-400 hidden sm:inline truncate max-w-xs">
                                          ({node.description})
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-4 shrink-0 font-mono text-xs">
                                      <div className="text-right">
                                        <span className="text-slate-700 font-semibold">
                                          Qty: <strong className="text-slate-900">{node.quantity}</strong> {node.uom}
                                        </span>
                                        {node.level > 1 && node.directQuantity !== node.quantity && (
                                          <div className="text-[9px] text-slate-400">
                                            ({node.directQuantity}/parent)
                                          </div>
                                        )}
                                      </div>

                                      <span className="text-slate-700 hidden sm:inline">
                                        Rate: {node.hasRate ? `₹${node.unitRate.toFixed(2)}` : 'No Rate'}
                                      </span>

                                      <span className="font-bold text-slate-900">
                                        ₹{node.extendedCost.toFixed(2)}
                                      </span>

                                      <button
                                        type="button"
                                        onClick={() => handleOpenQuickRate(node)}
                                        className="px-2 py-0.5 rounded text-[10px] font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 cursor-pointer"
                                      >
                                        + Price
                                      </button>
                                    </div>
                                  </div>

                                  {hasChildren && isExpanded && (
                                    <div className="space-y-1">
                                      {node.children!.map((child) => renderNode(child, depth + 1))}
                                    </div>
                                  )}
                                </div>
                              );
                            };

                            return multiLevelBomData.tree.map((rootNode) => renderNode(rootNode, 0));
                          })()
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QUICK RATE CONFIGURATION MODAL */}
      {quickRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-orange-500/15 text-orange-700 border border-orange-300/40 flex items-center justify-center shrink-0">
                  <Sparkles size={16} />
                </div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  Update Standard Rate (INR)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setQuickRateModal(null)}
                className="text-slate-400 hover:text-slate-800 p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveQuickRate} className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Item Name
                </label>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900">
                  {quickRateModal.name}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Standard Rate (₹ per {quickRateModal.uom}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={quickRateModal.rate}
                  onChange={(e) =>
                    setQuickRateModal({ ...quickRateModal, rate: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-hidden"
                  placeholder="0.00"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setQuickRateModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  Save Standard Rate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT CATEGORY MODAL */}
      {categoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-xl lg:max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Tag size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    {categoryModal.mode === 'CREATE' ? 'Add New Belongs To' : `Edit Belongs To — ${categoryForm.name}`}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCategoryModal(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveCategory} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                {categoryFormError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{categoryFormError}</span>
                  </div>
                )}

                <div className="space-y-4">
                  {/* Belongs To Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Belongs To Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={categoryForm.name}
                      onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                      placeholder="e.g. MHT-2100, Winding Head, Common Spares"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Description (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={categoryForm.description}
                      onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                      placeholder="e.g. EN24, EN8, EN19, IS2062 round bars, square rods, and plates for heavy duty machine frame fabrication..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setCategoryModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingCategory || isUpdatingCategory}
                  className="inline-flex items-center gap-1.5 px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-md cursor-pointer transition-all disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>
                    {isCreatingCategory || isUpdatingCategory
                      ? 'Saving...'
                      : categoryModal.mode === 'EDIT'
                        ? 'Update Category'
                        : 'Save Category'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CATEGORY PREVIEW DOSSIER MODAL WITH FULL AUDIT TRAIL */}
      {previewCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-2xl lg:max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Tag size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    {previewCategory.name}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${previewCategory.isActive !== false
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${previewCategory.isActive !== false ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                      />
                      <span>{previewCategory.isActive !== false ? 'Active' : 'Inactive'}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const cat = previewCategory;
                    setPreviewCategory(null);
                    handleOpenEditCategory(cat);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                >
                  <Edit2 size={13} className="text-slate-500" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewCategory(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Dossier Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Description & Scope */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                  <Layers size={14} className="text-orange-500" />
                  Category Description
                </span>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {previewCategory.description || 'No description recorded for this category.'}
                </p>
              </div>

              {/* Record Audit & Universal Action Tracking Trail */}
              <div className="pt-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-orange-500" />
                  <span>Audit Trail &amp; Record History</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Created By Card */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                        <UserCheck size={16} />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Created By
                        </span>
                        <span className="text-xs font-bold text-slate-900 block mt-0.5">
                          {previewCategory.createdByName || 'System Provisioned'}
                        </span>
                        {previewCategory.createdById && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            User ID: {previewCategory.createdById.slice(0, 8)}...
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                        <Clock size={11} className="text-slate-400" />
                        Created At
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                        {previewCategory.createdAt
                          ? new Date(previewCategory.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short'
                          })
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Last Updated By Card */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                        <UserCheck size={16} />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Last Updated By
                        </span>
                        <span className="text-xs font-bold text-slate-900 block mt-0.5">
                          {previewCategory.updatedByName || previewCategory.createdByName || 'System Provisioned'}
                        </span>
                        {previewCategory.updatedById && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            User ID: {previewCategory.updatedById.slice(0, 8)}...
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                        <Clock size={11} className="text-slate-400" />
                        Updated At
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                        {previewCategory.updatedAt
                          ? new Date(previewCategory.updatedAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short'
                          })
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT SUB-STAGE MODAL */}
      {subStageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-xl lg:max-w-2xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Workflow size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    {subStageModal.mode === 'CREATE' ? 'Add New Sub-Stage' : `Edit Sub-Stage — ${subStageForm.name}`}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSubStageModal(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveSubStage} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                {subStageFormError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{subStageFormError}</span>
                  </div>
                )}

                <div className="space-y-4">
                  {/* Sub-Stage Name */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Sub-Stage Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={subStageForm.name}
                      onChange={(e) => setSubStageForm({ ...subStageForm, name: e.target.value })}
                      placeholder="e.g. 3D CAD Modeling & Kinematic Simulation"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Description (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={subStageForm.description}
                      onChange={(e) => setSubStageForm({ ...subStageForm, description: e.target.value })}
                      placeholder="Briefly describe the deliverables, verification criteria, or engineering scope for this sub-stage..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSubStageModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingSubStage || isUpdatingSubStage}
                  className="inline-flex items-center gap-1.5 px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-md cursor-pointer transition-all disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>
                    {isCreatingSubStage || isUpdatingSubStage
                      ? 'Saving...'
                      : subStageModal.mode === 'EDIT'
                        ? 'Update Sub-Stage'
                        : 'Save Sub-Stage'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUB-STAGE PREVIEW DOSSIER MODAL WITH FULL AUDIT TRAIL */}
      {previewSubStage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-2xl lg:max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Workflow size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    {previewSubStage.name || previewSubStage.subStageName}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${previewSubStage.isActive !== false
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${previewSubStage.isActive !== false ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                      />
                      <span>{previewSubStage.isActive !== false ? 'Active' : 'Inactive'}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const s = previewSubStage;
                    setPreviewSubStage(null);
                    handleOpenEditSubStage(s);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                >
                  <Edit2 size={13} className="text-slate-500" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSubStage(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Dossier Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Description & Scope */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                  <Layers size={14} className="text-orange-500" />
                  Sub-Stage Description
                </span>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {previewSubStage.description || 'No description recorded for this sub-stage.'}
                </p>
              </div>

              {/* Record Audit & Universal Action Tracking Trail */}
              <div className="pt-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-orange-500" />
                  <span>Audit Trail &amp; Record History</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Created By Card */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                        <UserCheck size={16} />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Created By
                        </span>
                        <span className="text-xs font-bold text-slate-900 block mt-0.5">
                          {previewSubStage.createdByName || 'System Provisioned'}
                        </span>
                        {previewSubStage.createdById && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            User ID: {previewSubStage.createdById.slice(0, 8)}...
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                        <Clock size={11} className="text-slate-400" />
                        Created At
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                        {previewSubStage.createdAt
                          ? new Date(previewSubStage.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short'
                          })
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Last Updated By Card */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                        <UserCheck size={16} />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Last Updated By
                        </span>
                        <span className="text-xs font-bold text-slate-900 block mt-0.5">
                          {previewSubStage.updatedByName || previewSubStage.createdByName || 'System Provisioned'}
                        </span>
                        {previewSubStage.updatedById && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            User ID: {previewSubStage.updatedById.slice(0, 8)}...
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                        <Clock size={11} className="text-slate-400" />
                        Updated At
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                        {previewSubStage.updatedAt
                          ? new Date(previewSubStage.updatedAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short'
                          })
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FULLSCREEN PHOTO VIEWER MODAL */}
      {photoViewerModal?.isOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setPhotoViewerModal(null)}
              className="absolute -top-10 right-0 text-white hover:text-orange-400 p-1.5 transition-colors cursor-pointer"
              title="Close full-size photo"
            >
              <X size={24} />
            </button>
            <img
              src={photoViewerModal.url}
              alt={photoViewerModal.title}
              className="max-w-full max-h-[80vh] object-contain rounded-xl border border-white/20 shadow-2xl"
            />
            <div className="mt-3 px-4 py-1.5 rounded-full bg-black/60 text-white text-xs font-medium border border-white/10 backdrop-blur-xs">
              {photoViewerModal.title}
            </div>
          </div>
        </div>
      )}
      {/* BULK IMPORT MODAL */}
      <FgBulkImportModal
        isOpen={isFgBulkImportOpen}
        onClose={() => setIsFgBulkImportOpen(false)}
        existingItems={catalogFgItems}
        onSuccess={() => {
          refetchFg();
          refetchCategories();
          showToast('All set! Design Drawings imported successfully.');
        }}
      />
    </div>
  );
}
