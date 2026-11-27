'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  Users,
  Search,
  Plus,
  X,
  CheckCircle2,
  FileText,
  CreditCard,
  ShieldCheck,
  Star,
  Phone,
  Mail,
  RotateCcw,
  Edit2,
  Eye,
  Lock,
  Clock,
  UserCheck,
  MapPin,
  Tag,
  AlertCircle,
  Save,
  Briefcase,
  Workflow,
  Layers,
  ChevronRight,
  Trash2,
  Globe,
  UploadCloud,
  Loader2,
  Image as ImageIcon,
  Sliders
} from 'lucide-react';
import ModuleGovernanceSettings, { GovernanceSubTab } from '../../../components/ui/ModuleGovernanceSettings';
import {
  useGetSubStageMastersQuery,
  useCreateSubStageMasterMutation,
  useUpdateSubStageMasterMutation,
  useDeleteSubStageMasterMutation,
  useGetDepartmentUsersQuery
} from '../../project-setup/api/projectApi';
import {
  useGetVendorsQuery,
  useCreateVendorMutation,
  useUpdateVendorMutation,
  useDeleteVendorMutation,
  useUpdatePurchaseConfigMutation,
  useGetPurchaseConfigQuery,
  useUploadDirectToS3Mutation
} from '../api/purchaseApi';
import { useAppDispatch } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import ExcelColumnFilter, { DistinctValueItem } from '../../../components/ui/ExcelColumnFilter';
import SmartSelect from '../../../components/ui/SmartSelect';

export default function PurchaseMastersTab({
  initialSubTab,
  settingsSubTab = 'prefix'
}: {
  initialSubTab?: 'vendors' | 'company' | 'policy' | 'sub-stages' | 'approval' | 'settings';
  settingsSubTab?: GovernanceSubTab;
} = {}) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();

  const isSettingsRoute =
    pathname?.includes('/purchase/masters/settings') ||
    pathname?.endsWith('/policy') ||
    pathname?.endsWith('/approval');

  const resolvedSettingsSubTab: GovernanceSubTab =
    settingsSubTab ||
    (pathname?.endsWith('/approval')
      ? 'approval'
      : pathname?.endsWith('/time-policy')
        ? 'time-policy'
        : 'prefix');

  const activeSubTab: 'vendors' | 'company' | 'policy' | 'sub-stages' | 'approval' | 'settings' =
    initialSubTab ||
    (isSettingsRoute
      ? 'settings'
      : pathname?.endsWith('/company')
        ? 'company'
        : pathname?.endsWith('/sub-stages')
          ? 'sub-stages'
          : 'vendors');

  const { data: vendorData, isLoading, refetch: refetchVendors } = useGetVendorsQuery({ includeInactive: true });
  const { data: configData, refetch: refetchConfig } = useGetPurchaseConfigQuery(undefined);

  const [createVendor, { isLoading: isCreatingVendor }] = useCreateVendorMutation();
  const [updateVendor, { isLoading: isUpdatingVendor }] = useUpdateVendorMutation();
  const [deleteVendor] = useDeleteVendorMutation();
  const [updatePurchaseConfig] = useUpdatePurchaseConfigMutation();
  const [uploadDirectToS3] = useUploadDirectToS3Mutation();

  // Users Query for Outward PO Approver Assignment
  const { data: usersData } = useGetDepartmentUsersQuery(undefined, {
    skip: activeSubTab !== 'approval'
  });
  const allUsers = useMemo(() => usersData?.users || [], [usersData]);
  const [selectedApproverUserId, setSelectedApproverUserId] = useState('');
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);

  // Purchase Sub-Stage Masters Query & Mutations
  const {
    data: subStagesData,
    isLoading: isSubStagesLoading,
    refetch: refetchSubStages
  } = useGetSubStageMastersQuery(
    activeSubTab === 'sub-stages' ? { departmentModule: 'purchase' } : undefined,
    { skip: activeSubTab !== 'sub-stages' }
  );
  const [createSubStage, { isLoading: isCreatingSubStage }] = useCreateSubStageMasterMutation();
  const [updateSubStage, { isLoading: isUpdatingSubStage }] = useUpdateSubStageMasterMutation();
  const [deleteSubStage] = useDeleteSubStageMasterMutation();

  const subStages = useMemo(() => subStagesData?.subStages || [], [subStagesData]);

  // Sub-Stage In-Line Search
  const [subStageSearch, setSubStageSearch] = useState('');

  // Sub-Stage Column-Based Excel Filters
  const [subStageExcelFilters, setSubStageExcelFilters] = useState<{
    name: string[] | null;
    status: string[] | null;
  }>({
    name: null,
    status: null
  });

  // Sub-Stage Sorting
  const [subStageSortField, setSubStageSortField] = useState<string>('name');
  const [subStageSortDirection, setSubStageSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleSubStageSortChange = (field: string, direction: 'asc' | 'desc') => {
    setSubStageSortField(field);
    setSubStageSortDirection(direction);
  };

  // Sub-Stage Modal State
  const [subStageModal, setSubStageModal] = useState<{
    isOpen: boolean;
    mode: 'CREATE' | 'EDIT';
    item?: any;
  } | null>(null);

  // Sub-Stage Preview Dossier Modal State
  const [previewSubStage, setPreviewSubStage] = useState<any | null>(null);

  // Sub-Stage Form State
  const [subStageForm, setSubStageForm] = useState({
    name: '',
    description: '',
    isActive: true
  });
  const [subStageFormError, setSubStageFormError] = useState('');

  const distinctSubStageNames = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    subStages.forEach((s: any) => {
      const val = (s.name || s.subStageName || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([value, count]) => ({ value, count }));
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

  const filteredAndSortedSubStages = useMemo(() => {
    let result = [...subStages];

    if (subStageSearch.trim()) {
      const q = subStageSearch.toLowerCase().trim();
      result = result.filter(
        (s: any) =>
          (s.name || s.subStageName || '').toLowerCase().includes(q) ||
          (s.description || '').toLowerCase().includes(q)
      );
    }

    if (subStageExcelFilters.name && subStageExcelFilters.name.length > 0) {
      result = result.filter((s: any) =>
        subStageExcelFilters.name!.includes((s.name || s.subStageName || '').trim())
      );
    }

    if (subStageExcelFilters.status && subStageExcelFilters.status.length > 0) {
      result = result.filter((s: any) => {
        const statusStr = s.isActive !== false ? 'Active' : 'Inactive';
        return subStageExcelFilters.status!.includes(statusStr);
      });
    }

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

  const hasActiveSubStageFilters = Boolean(
    subStageSearch.trim() ||
    (subStageExcelFilters.name && subStageExcelFilters.name.length > 0) ||
    (subStageExcelFilters.status && subStageExcelFilters.status.length > 0)
  );

  const handleResetSubStageFilters = () => {
    setSubStageSearch('');
    setSubStageExcelFilters({ name: null, status: null });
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
        departmentModule: 'purchase'
      }).unwrap();
      dispatch(addToast({ type: 'success', message: res?.message || 'Updated sub-stage status.' }));
      refetchSubStages();
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Could not update sub-stage status.' }));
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
          departmentModule: 'purchase'
        }).unwrap();
        dispatch(addToast({ type: 'success', message: res?.message || 'All set! Purchase sub-stage created.' }));
      } else {
        const res: any = await updateSubStage({
          id: subStageModal?.item?.id || subStageModal?.item?._id,
          name: subStageForm.name.trim(),
          description: subStageForm.description.trim(),
          isActive: subStageForm.isActive,
          departmentModule: 'purchase'
        }).unwrap();
        dispatch(addToast({ type: 'success', message: res?.message || 'All set! Purchase sub-stage updated.' }));
      }

      setSubStageModal(null);
      refetchSubStages();
    } catch (err: any) {
      setSubStageFormError(err?.data?.message || err?.message || 'We could not save this sub-stage right now.');
    }
  };


  const vendors = vendorData?.vendors || [];
  const [policyForm, setPolicyForm] = useState<any>(null);
  const currentPolicy = policyForm || vendorData?.prefixLockPolicy || {
    vendorPrefix: 'VND',
    rfqPrefix: 'RFQ',
    inwardQuotePrefix: 'VQT',
    poPrefix: 'PO',
    billPrefix: 'PB',
    lockPoAfterApproval: true,
    approverUserIds: [],
    approverUsers: [],
    requireApprovalBeforePoRelease: true,
    editTimeLimitMode: 'UNLIMITED',
    editTimeLimitHours: 0,
    deleteTimeLimitMode: 'UNLIMITED',
    deleteTimeLimitHours: 0
  };

  const handleSaveApprovalPolicy = async (customPolicy?: any) => {
    const policyToSave = customPolicy || currentPolicy;
    setIsSavingPolicy(true);
    try {
      await updatePurchaseConfig({ prefixLockPolicy: policyToSave }).unwrap();
      dispatch(addToast({ type: 'success', message: 'All set! Outward PO approval & time policies saved.' }));
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'We could not save the policy right now.' }));
    } finally {
      setIsSavingPolicy(false);
    }
  };

  // Dedicated In-Line Search Bar State
  const [searchTerm, setSearchTerm] = useState('');

  // Column-Based Excel Filters State
  const [excelFilters, setExcelFilters] = useState<{
    name: string[] | null;
    type: string[] | null;
    natureOfWork: string[] | null;
    priority: string[] | null;
    email: string[] | null;
    phone: string[] | null;
    contactPerson: string[] | null;
    gstin: string[] | null;
    paymentTerm: string[] | null;
    status: string[] | null;
  }>({
    name: null,
    type: null,
    natureOfWork: null,
    priority: null,
    email: null,
    phone: null,
    contactPerson: null,
    gstin: null,
    paymentTerm: null,
    status: null
  });

  // Sorting State
  const [sortField, setSortField] = useState<string>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const handleSortChange = (field: string, direction: 'asc' | 'desc') => {
    setSortField(field);
    setSortDirection(direction);
  };

  // Vendor Modal State (Add / Edit)
  const [vendorModal, setVendorModal] = useState<{
    isOpen: boolean;
    mode: 'CREATE' | 'EDIT';
    item?: any;
  } | null>(null);

  // Vendor Preview Dossier Modal State
  const [previewVendor, setPreviewVendor] = useState<any | null>(null);

  // Vendor Form State (10 fields from user Excel specification)
  const [vendorForm, setVendorForm] = useState({
    name: '',
    type: 'MANUFACTURER',
    natureOfWork: '',
    priority: 'P1 - High',
    address: '',
    email: '',
    phone: '',
    contactPerson: '',
    gstin: '',
    paymentTerm: '30 Days Net'
  });
  const [formError, setFormError] = useState('');

  // Company Profile State (Plant / Purchasing Entity)
  const [companyProfile, setCompanyProfile] = useState<{
    legalEntityName: string;
    tradeName?: string;
    tagline: string;
    cin: string;
    pan: string;
    gstin: string;
    state?: string;
    stateCode?: string;
    msmeUdyamNumber?: string;
    registeredOffice: string;
    unit1Plant: string;
    dispatchAddress?: string;
    billingEmail: string;
    purchaseEmail: string;
    supportEmail?: string;
    phone: string;
    altPhone?: string;
    websiteUrl?: string;
    bankName: string;
    bankBranch: string;
    accountNumber: string;
    accountType?: string;
    ifscCode: string;
    swiftCode?: string;
    authorizedSignatory: string;
    signatoryDesignation: string;
    department?: string;
    logoUrl?: string;
    iconUrl?: string;
    standardPoTerms: string[];
  }>({
    legalEntityName: 'Machine House - Winding Technologies Pvt Ltd',
    tradeName: 'Machine House',
    tagline: 'House of Innovations.....',
    cin: 'U29253PN2015PTC155421',
    pan: 'AACCM8892K',
    gstin: '27AACCM8892K1Z8',
    state: 'Maharashtra',
    stateCode: '27',
    msmeUdyamNumber: 'UDYAM-MH-26-0038192',
    registeredOffice: 'Plot No. 44, Electronic Zone, MIDC Bhosari, Pune - 411026, Maharashtra, India',
    unit1Plant: 'Plot No. 12/B, Industrial Sector 7, Chakan Industrial Area, Pune - 410501, Maharashtra, India',
    dispatchAddress: 'Gate No. 3, Machine House Plant 1, Chakan Phase II, Pune - 410501',
    billingEmail: 'accounts@machinehouse.in',
    purchaseEmail: 'purchase@machinehouse.in',
    supportEmail: 'service@machinehouse.in',
    phone: '+91 20 2712 4490',
    altPhone: '+91 98220 18490',
    websiteUrl: 'https://machinehouse.in',
    bankName: 'HDFC Bank Ltd',
    bankBranch: 'Bhosari Industrial Branch, Pune',
    accountNumber: '50200028479218',
    accountType: 'Current Account',
    ifscCode: 'HDFC0001824',
    swiftCode: 'HDFCINBB',
    authorizedSignatory: 'Arshad Asraf',
    signatoryDesignation: 'Managing Director & Plant Head',
    department: 'Corporate & Operations',
    logoUrl: '/branding/mh_logo_plate.png',
    iconUrl: '/branding/mh_icon.png',
    standardPoTerms: [
      '1. Materials must be supplied strictly as per the specifications, drawings, and make mentioned in this Outward PO.',
      '2. Test certificates (MTR / Mill TC / Guarantee Certificate) must accompany every consignment.',
      '3. Materials are subject to physical count, store verification, and Incoming Quality Control (IQC) inspection at our plant.',
      '4. Any rejected or non-conforming goods will be quarantined and returned at vendor cost and risk within 15 days.',
      '5. Invoices must clearly cite our Outward PO Number, HSN/SAC codes, and vehicle registration numbers.',
      '6. Payment terms shall apply from the date of final store acceptance (GRN sign-off), not invoice date.'
    ]
  });

  const [isSavingCompanyProfile, setIsSavingCompanyProfile] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingIcon, setIsUploadingIcon] = useState(false);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const iconInputRef = React.useRef<HTMLInputElement | null>(null);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  const handleUploadBrandingImage = async (file: File, type: 'logo' | 'icon') => {
    if (!file) return;
    const isLogo = type === 'logo';
    if (isLogo) setIsUploadingLogo(true);
    else setIsUploadingIcon(true);

    try {
      const base64 = await fileToBase64(file);
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const folder = isLogo ? 'logos' : 'icons';
      const key = `company/branding/${folder}/${Date.now()}_${cleanName}`;

      const uploadRes = await uploadDirectToS3({
        key,
        contentType: file.type || 'image/png',
        base64Data: base64
      }).unwrap();

      const targetUrl = uploadRes?.url || uploadRes?.permanentUrl || base64;
      const updatedProfile = {
        ...companyProfile,
        [isLogo ? 'logoUrl' : 'iconUrl']: targetUrl
      };
      setCompanyProfile(updatedProfile);

      // Auto-persist to company config in backend
      try {
        await updatePurchaseConfig({ companyProfile: updatedProfile }).unwrap();
        refetchConfig();
      } catch (saveErr) {
        // Non-blocking, user can still click Save Company Profile
      }

      dispatch(
        addToast({
          type: 'success',
          message: `All set! ${isLogo ? 'Corporate logo plate' : 'Brand circular icon'} uploaded to S3 bucket.`
        })
      );
    } catch (err: any) {
      console.warn('S3 branding upload fallback to base64', err);
      const base64 = await fileToBase64(file);
      const updatedProfile = {
        ...companyProfile,
        [isLogo ? 'logoUrl' : 'iconUrl']: base64
      };
      setCompanyProfile(updatedProfile);
      dispatch(
        addToast({
          type: 'warning',
          message: 'Saved image locally (S3 upload encountered an issue).'
        })
      );
    } finally {
      if (isLogo) setIsUploadingLogo(false);
      else setIsUploadingIcon(false);
    }
  };

  // Sync state from live backend config or vendorData
  React.useEffect(() => {
    if (configData?.companyProfile) {
      setCompanyProfile((prev) => ({
        ...prev,
        ...configData.companyProfile
      }));
    } else if (vendorData?.companyProfile) {
      setCompanyProfile((prev) => ({
        ...prev,
        ...vendorData.companyProfile
      }));
    }
  }, [configData, vendorData]);

  const handleSaveCompanyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingCompanyProfile(true);
    try {
      await updatePurchaseConfig({ companyProfile }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          message: 'All set! Company profile and Outward PO template updated successfully.'
        })
      );
      refetchConfig();
      if (refetchVendors) refetchVendors();
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          message: err?.data?.message || err?.message || 'We could not save the company profile right now.'
        })
      );
    } finally {
      setIsSavingCompanyProfile(false);
    }
  };

  const handleUpdatePoTerm = (index: number, val: string) => {
    setCompanyProfile((prev) => {
      const copy = [...prev.standardPoTerms];
      copy[index] = val;
      return { ...prev, standardPoTerms: copy };
    });
  };

  const handleAddPoTerm = () => {
    setCompanyProfile((prev) => ({
      ...prev,
      standardPoTerms: [
        ...prev.standardPoTerms,
        `${prev.standardPoTerms.length + 1}. New purchase order term clause.`
      ]
    }));
  };

  const handleRemovePoTerm = (index: number) => {
    setCompanyProfile((prev) => ({
      ...prev,
      standardPoTerms: prev.standardPoTerms.filter((_, idx) => idx !== index)
    }));
  };

  // Distinct Values for Excel Column Filters
  const distinctVendorNames = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.name || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctTypes = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.type || 'MANUFACTURER').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctNatureOfWorks = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.natureOfWork || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctPriorities = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.priority || 'P1 - High').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctEmails = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.email || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctPhones = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.phone || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctContactPersons = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.contactPerson || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctGstins = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.gstin || '').trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctPaymentTerms = useMemo<DistinctValueItem[]>(() => {
    const counts = new Map<string, number>();
    vendors.forEach((v: any) => {
      const val = (v.paymentTerm || (v.paymentTermsDays ? `${v.paymentTermsDays} Days` : '30 Days Net')).trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [vendors]);

  const distinctStatuses = useMemo<DistinctValueItem[]>(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    vendors.forEach((v: any) => {
      if (v.isActive !== false) activeCount++;
      else inactiveCount++;
    });
    const items: DistinctValueItem[] = [];
    if (activeCount > 0) items.push({ value: 'Active', count: activeCount });
    if (inactiveCount > 0) items.push({ value: 'Inactive', count: inactiveCount });
    return items;
  }, [vendors]);

  // Filtered & Sorted Vendors List
  const filteredAndSortedVendors = useMemo(() => {
    let result = [...vendors];

    // 1. In-line text search across all attributes
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      result = result.filter(
        (v: any) =>
          (v.name || '').toLowerCase().includes(q) ||
          (v.vendorCode || '').toLowerCase().includes(q) ||
          (v.type || '').toLowerCase().includes(q) ||
          (v.natureOfWork || '').toLowerCase().includes(q) ||
          (v.priority || '').toLowerCase().includes(q) ||
          (v.address || '').toLowerCase().includes(q) ||
          (v.email || '').toLowerCase().includes(q) ||
          (v.phone || '').toLowerCase().includes(q) ||
          (v.contactPerson || '').toLowerCase().includes(q) ||
          (v.gstin || '').toLowerCase().includes(q) ||
          (v.paymentTerm || '').toLowerCase().includes(q)
      );
    }

    // 2. Column-based Excel filters
    if (excelFilters.name && excelFilters.name.length > 0) {
      result = result.filter((v: any) => excelFilters.name!.includes((v.name || '').trim()));
    }
    if (excelFilters.type && excelFilters.type.length > 0) {
      result = result.filter((v: any) => excelFilters.type!.includes((v.type || 'MANUFACTURER').trim()));
    }
    if (excelFilters.natureOfWork && excelFilters.natureOfWork.length > 0) {
      result = result.filter((v: any) => excelFilters.natureOfWork!.includes((v.natureOfWork || '').trim()));
    }
    if (excelFilters.priority && excelFilters.priority.length > 0) {
      result = result.filter((v: any) => excelFilters.priority!.includes((v.priority || 'P1 - High').trim()));
    }
    if (excelFilters.email && excelFilters.email.length > 0) {
      result = result.filter((v: any) => excelFilters.email!.includes((v.email || '').trim()));
    }
    if (excelFilters.phone && excelFilters.phone.length > 0) {
      result = result.filter((v: any) => excelFilters.phone!.includes((v.phone || '').trim()));
    }
    if (excelFilters.contactPerson && excelFilters.contactPerson.length > 0) {
      result = result.filter((v: any) => excelFilters.contactPerson!.includes((v.contactPerson || '').trim()));
    }
    if (excelFilters.gstin && excelFilters.gstin.length > 0) {
      result = result.filter((v: any) => excelFilters.gstin!.includes((v.gstin || '').trim()));
    }
    if (excelFilters.paymentTerm && excelFilters.paymentTerm.length > 0) {
      result = result.filter((v: any) => {
        const pt = v.paymentTerm || (v.paymentTermsDays ? `${v.paymentTermsDays} Days` : '30 Days Net');
        return excelFilters.paymentTerm!.includes(pt.trim());
      });
    }
    if (excelFilters.status && excelFilters.status.length > 0) {
      result = result.filter((v: any) => {
        const s = v.isActive !== false ? 'Active' : 'Inactive';
        return excelFilters.status!.includes(s);
      });
    }

    // 3. Sorting
    result.sort((a: any, b: any) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA === undefined || valA === null) valA = '';
      if (valB === undefined || valB === null) valB = '';

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [vendors, searchTerm, excelFilters, sortField, sortDirection]);

  const hasActiveFilters = useMemo(() => {
    return (
      Boolean(searchTerm.trim()) ||
      excelFilters.name !== null ||
      excelFilters.type !== null ||
      excelFilters.natureOfWork !== null ||
      excelFilters.priority !== null ||
      excelFilters.email !== null ||
      excelFilters.phone !== null ||
      excelFilters.contactPerson !== null ||
      excelFilters.gstin !== null ||
      excelFilters.paymentTerm !== null ||
      excelFilters.status !== null
    );
  }, [searchTerm, excelFilters]);

  const handleResetFilters = () => {
    setSearchTerm('');
    setExcelFilters({
      name: null,
      type: null,
      natureOfWork: null,
      priority: null,
      email: null,
      phone: null,
      contactPerson: null,
      gstin: null,
      paymentTerm: null,
      status: null
    });
    setSortField('name');
    setSortDirection('asc');
  };

  const handleOpenCreateVendor = () => {
    setVendorForm({
      name: '',
      type: 'MANUFACTURER',
      natureOfWork: '',
      priority: 'P1 - High',
      address: '',
      email: '',
      phone: '',
      contactPerson: '',
      gstin: '',
      paymentTerm: '30 Days Net'
    });
    setFormError('');
    setVendorModal({ isOpen: true, mode: 'CREATE' });
  };

  const handleOpenEditVendor = (v: any) => {
    setVendorForm({
      name: v.name || '',
      type: v.type || 'MANUFACTURER',
      natureOfWork: v.natureOfWork || '',
      priority: v.priority || 'P1 - High',
      address: v.address || '',
      email: v.email || '',
      phone: v.phone || '',
      contactPerson: v.contactPerson || '',
      gstin: v.gstin || '',
      paymentTerm: v.paymentTerm || (v.paymentTermsDays ? `${v.paymentTermsDays} Days` : '30 Days Net')
    });
    setFormError('');
    setVendorModal({ isOpen: true, mode: 'EDIT', item: v });
  };

  const handleToggleStatus = async (v: any) => {
    try {
      const res: any = await deleteVendor(v.id || v._id).unwrap();
      dispatch(addToast({ type: 'success', message: res?.message || 'Updated vendor status.' }));
      refetchVendors();
    } catch (err: any) {
      dispatch(addToast({ type: 'error', message: err?.data?.message || 'Could not update vendor status.' }));
    }
  };

  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorForm.name.trim()) {
      setFormError('Vendor Name is compulsory.');
      return;
    }

    setFormError('');

    try {
      if (vendorModal?.mode === 'CREATE') {
        const res: any = await createVendor(vendorForm).unwrap();
        dispatch(addToast({ type: 'success', message: res?.message || 'All set! Vendor saved successfully.' }));
      } else {
        const res: any = await updateVendor({
          id: vendorModal?.item?.id || vendorModal?.item?._id,
          ...vendorForm
        }).unwrap();
        dispatch(addToast({ type: 'success', message: res?.message || 'All set! Vendor updated successfully.' }));
      }

      setVendorModal(null);
      refetchVendors();
    } catch (err: any) {
      setFormError(err?.data?.message || err?.message || 'We could not save this vendor right now.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-Tab Switcher (Button-Type Segmented Pill Tabs) */}
      <div className="flex items-center gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit border border-slate-200">
        <Link
          href="/purchase/masters/vendors"
          className={`flex items-center gap-2 px-4 py-2 text-xs rounded-xl font-bold transition-all ${activeSubTab === 'vendors'
            ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
        >
          <Building2 size={14} />
          <span>Vendor Master</span>
          {vendors.length > 0 && (
            <span
              className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${activeSubTab === 'vendors' ? 'bg-white text-orange-600' : 'bg-slate-200 text-slate-700'
                }`}
            >
              {vendors.length}
            </span>
          )}
        </Link>

        <Link
          href="/purchase/masters/company"
          className={`flex items-center gap-2 px-4 py-2 text-xs rounded-xl font-bold transition-all ${activeSubTab === 'company'
            ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
        >
          <ShieldCheck size={14} />
          <span>Company Profile &amp; PO Terms</span>
        </Link>

        <Link
          href="/purchase/masters/sub-stages"
          className={`flex items-center gap-2 px-4 py-2 text-xs rounded-xl font-bold transition-all ${activeSubTab === 'sub-stages'
            ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
        >
          <Workflow size={14} />
          <span>Sub-Stages</span>
          {subStages.length > 0 && (
            <span
              className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${activeSubTab === 'sub-stages' ? 'bg-white text-orange-600' : 'bg-slate-200 text-slate-700'
                }`}
            >
              {subStages.length}
            </span>
          )}
        </Link>

        <Link
          href="/purchase/masters/settings/prefix"
          className={`flex items-center gap-2 px-4 py-2 text-xs rounded-xl font-bold transition-all ${activeSubTab === 'settings'
            ? 'bg-orange-500 text-white shadow-xs shadow-orange-500/20'
            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
        >
          <Sliders size={14} />
          <span>Settings</span>
        </Link>
      </div>

      {/* SUB-VIEW 3: SETTINGS & GOVERNANCE */}
      {activeSubTab === 'settings' && (
        <ModuleGovernanceSettings
          moduleKey="purchase"
          moduleTitle="Purchase & Sourcing"
          basePath="/purchase/masters/settings"
          activeSubTab={resolvedSettingsSubTab}
        />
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
                    {subStageModal.mode === 'CREATE' ? 'Add New Purchase Sub-Stage' : `Edit Sub-Stage — ${subStageForm.name}`}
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
                      placeholder="e.g. Sourcing RM & BO Quotes, Commercial PO Release..."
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
                      placeholder="Briefly describe procurement scope, supplier RFQ milestones, or delivery tracking requirements..."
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
                  <span>Audit Trail & Record History</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Created By Card */}
                  <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3 shadow-2xs">
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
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

      {/* ADD / EDIT VENDOR MODAL */}
      {vendorModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-3xl lg:max-w-4xl max-h-[92vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Building2 size={18} />
                </div>
                <div>
                  <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                    {vendorModal.mode === 'CREATE' ? 'Add New Vendor' : `Edit Vendor — ${vendorForm.name}`}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setVendorModal(null)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveVendor} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                {formError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* 1. Vendor Names */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Vendor Names *
                    </label>
                    <input
                      type="text"
                      required
                      value={vendorForm.name}
                      onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })}
                      placeholder="e.g. Hiwin Motion Controls India Pvt Ltd"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* 2. Type */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Type
                    </label>
                    <SmartSelect
                      value={vendorForm.type}
                      onChange={(e) => setVendorForm({ ...vendorForm, type: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-orange-500"
                    >
                      <option value="MANUFACTURER">Manufacturer</option>
                      <option value="TRADER">Trader</option>
                      <option value="FABRICATOR">Fabricator</option>
                      <option value="SERVICE_PROVIDER">Service Provider</option>
                      <option value="OEM">OEM</option>
                      <option value="DISTRIBUTOR">Distributor / Dealer</option>
                    </SmartSelect>
                  </div>

                  {/* 3. Nature of Work */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Nature of Work
                    </label>
                    <input
                      type="text"
                      value={vendorForm.natureOfWork}
                      onChange={(e) => setVendorForm({ ...vendorForm, natureOfWork: e.target.value })}
                      placeholder="e.g. Machined Parts, Laser Cutting, Fasteners, Electrical"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* 4. Priority */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Priority
                    </label>
                    <SmartSelect
                      value={vendorForm.priority}
                      onChange={(e) => setVendorForm({ ...vendorForm, priority: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:bg-white focus:border-orange-500"
                    >
                      <option value="P1 - High">P1 - High / Strategic</option>
                      <option value="P2 - Medium">P2 - Medium / Preferred</option>
                      <option value="P3 - Low">P3 - Low / Secondary</option>
                    </SmartSelect>
                  </div>

                  {/* 8. Name (Contact Person) */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Name (Contact Person)
                    </label>
                    <input
                      type="text"
                      value={vendorForm.contactPerson}
                      onChange={(e) => setVendorForm({ ...vendorForm, contactPerson: e.target.value })}
                      placeholder="e.g. Suresh Menon"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* 7. Contact No */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Contact No
                    </label>
                    <input
                      type="text"
                      value={vendorForm.phone}
                      onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })}
                      placeholder="e.g. +91 98450 12345"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* 6. Email ID */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Email ID
                    </label>
                    <input
                      type="email"
                      value={vendorForm.email}
                      onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })}
                      placeholder="e.g. sales@vendor.com"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* 9. GST No */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      GST No
                    </label>
                    <input
                      type="text"
                      value={vendorForm.gstin}
                      onChange={(e) => setVendorForm({ ...vendorForm, gstin: e.target.value.toUpperCase() })}
                      placeholder="e.g. 29AABCH1234F1Z5"
                      maxLength={15}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono uppercase font-semibold text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* 10. Payment Term */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Payment Term
                    </label>
                    <input
                      type="text"
                      value={vendorForm.paymentTerm}
                      onChange={(e) => setVendorForm({ ...vendorForm, paymentTerm: e.target.value })}
                      placeholder="e.g. 30 Days Net, 45 Days, Immediate, 50% Advance + 50% Against Delivery"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>

                  {/* 5. Address */}
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-800 mb-1">
                      Address
                    </label>
                    <textarea
                      rows={2}
                      value={vendorForm.address}
                      onChange={(e) => setVendorForm({ ...vendorForm, address: e.target.value })}
                      placeholder="Plant / Registered office address, city, state, pin code..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setVendorModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingVendor || isUpdatingVendor}
                  className="inline-flex items-center gap-1.5 px-6 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold shadow-md cursor-pointer transition-all disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>
                    {isCreatingVendor || isUpdatingVendor
                      ? 'Saving...'
                      : vendorModal.mode === 'EDIT'
                        ? 'Update Vendor'
                        : 'Save Vendor'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VENDOR PREVIEW DOSSIER MODAL WITH FULL AUDIT TRAIL */}
      {previewVendor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 md:p-6 overflow-y-auto">
          <div className="w-full max-w-3xl lg:max-w-4xl max-h-[92vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header Ribbon Standard (Crisp White Header with Amber Top Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Building2 size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold tracking-tight text-slate-900">
                      {previewVendor.name}
                    </h3>
                    {previewVendor.vendorCode && (
                      <span className="font-mono text-[10px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200">
                        {previewVendor.vendorCode}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.2 rounded-full text-[10px] font-bold ${previewVendor.isActive !== false
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                        }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${previewVendor.isActive !== false ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                      />
                      <span>{previewVendor.isActive !== false ? 'Active' : 'Inactive'}</span>
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {previewVendor.type || 'MANUFACTURER'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const v = previewVendor;
                    setPreviewVendor(null);
                    handleOpenEditVendor(v);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                >
                  <Edit2 size={13} className="text-slate-500" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewVendor(null)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Dossier Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              {/* Key Highlights Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Priority Tier</span>
                  <span className="text-xs font-bold text-slate-900 block mt-1">
                    {previewVendor.priority || 'P1 - High'}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Nature of Work</span>
                  <span className="text-xs font-bold text-slate-900 block mt-1">
                    {previewVendor.natureOfWork || 'General Supply'}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">GSTIN</span>
                  <span className="text-xs font-bold font-mono text-slate-900 block mt-1">
                    {previewVendor.gstin || '—'}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Payment Term</span>
                  <span className="text-xs font-bold text-slate-900 block mt-1">
                    {previewVendor.paymentTerm || (previewVendor.paymentTermsDays ? `${previewVendor.paymentTermsDays} Days` : '30 Days Net')}
                  </span>
                </div>
              </div>

              {/* Key Contact Information */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 shadow-2xs">
                <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                  <Users size={14} className="text-orange-500" />
                  Key Contact Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Contact Person</span>
                    <span className="text-xs font-semibold text-slate-800 block mt-0.5">
                      {previewVendor.contactPerson || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Phone / Mobile</span>
                    <span className="text-xs font-mono font-semibold text-slate-800 block mt-0.5">
                      {previewVendor.phone || '—'}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Email Address</span>
                    <span className="text-xs font-semibold text-slate-800 block mt-0.5 truncate">
                      {previewVendor.email || '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Plant / Registered Address */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5">
                <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                  <MapPin size={14} className="text-orange-500" />
                  Plant &amp; Registered Address
                </span>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {previewVendor.address || 'No physical address recorded for this vendor.'}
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
                          {previewVendor.createdByName || 'System Provisioned'}
                        </span>
                        {previewVendor.createdById && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            User ID: {previewVendor.createdById.slice(0, 8)}...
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
                        {previewVendor.createdAt
                          ? new Date(previewVendor.createdAt).toLocaleString('en-IN', {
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
                          {previewVendor.updatedByName || previewVendor.createdByName || 'System Provisioned'}
                        </span>
                        {previewVendor.updatedById && (
                          <span className="text-[10px] font-mono text-slate-400 block">
                            User ID: {previewVendor.updatedById.slice(0, 8)}...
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
                        {previewVendor.updatedAt
                          ? new Date(previewVendor.updatedAt).toLocaleString('en-IN', {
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
    </div>
  );
}
