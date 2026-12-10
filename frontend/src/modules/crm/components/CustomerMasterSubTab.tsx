'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Building2,
  Plus,
  Search,
  Filter,
  X,
  Eye,
  Edit,
  Trash2,
  Download,
  Copy,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  FileText,
  ShieldCheck,
  Loader2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  RotateCcw,
  FileSpreadsheet,
  Upload,
  Users,
  Clock,
  UserCheck
} from 'lucide-react';
import {
  useGetCustomersQuery,
  useGetCrmMastersQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useDeleteCustomerMutation
} from '../api/crmApi';
import { useGetModuleGovernanceQuery } from '../../admin/api/adminApi';
import { Customer, CustomerContactPerson } from '../types';
import CustomerBulkImportModal from './CustomerBulkImportModal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import ExcelColumnFilter from '../../../components/ui/ExcelColumnFilter';
import SmartSelect from '../../../components/ui/SmartSelect';
import TablePagination from '../../../components/ui/TablePagination';
import { computeNextCustomerCode, normalizeCustomerPrefix } from '../../../utils/customerDisplay';

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Puducherry', 'Chandigarh'
];

export default function CustomerMasterSubTab() {
  // Server-Side Pagination & Debounced Global Search (Default 50 rows/page)
  const [globalSearch, setGlobalSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [customerPage, setCustomerPage] = useState(1);
  const [customerPageSize, setCustomerPageSize] = useState(50);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(globalSearch.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [globalSearch]);

  useEffect(() => {
    setCustomerPage(1);
  }, [debouncedSearch, customerPageSize]);

  const {
    data,
    isLoading,
    isFetching: isFetchingCustomers,
    refetch
  } = useGetCustomersQuery({
    page: customerPage,
    limit: customerPageSize,
    search: debouncedSearch || undefined
  });
  const totalCustomersCount = data?.total ?? 0;
  const { data: crmMastersData } = useGetCrmMastersQuery();
  const { data: crmGovData } = useGetModuleGovernanceQuery('crm');
  const [createCustomer, { isLoading: isCreating }] = useCreateCustomerMutation();
  const [updateCustomer, { isLoading: isUpdating }] = useUpdateCustomerMutation();
  const [deleteCustomer] = useDeleteCustomerMutation();

  const customers: Customer[] = data?.customers || [];
  const govPrefixPolicy: any = crmGovData?.config?.prefixPolicy || {};
  const hasGovPrefix = Boolean(String(govPrefixPolicy.customerPrefix || '').trim());
  const rawCustomerPrefix = hasGovPrefix
    ? govPrefixPolicy.customerPrefix
    : crmMastersData?.masters?.prefixLockPolicy?.customerPrefix || 'CUST';
  const includeYearInCode = hasGovPrefix ? Boolean(govPrefixPolicy.includeYear) : false;
  const codePadLength = Math.max(1, Number(govPrefixPolicy.padLength) || 4);
  const masterCustomerStartSeq = hasGovPrefix
    ? 1
    : Number(crmMastersData?.masters?.prefixLockPolicy?.customerStartSeq ?? 1001);
  const masterCustomerPrefix = normalizeCustomerPrefix(rawCustomerPrefix, includeYearInCode);
  const nextSuggestedCustomerCode = useMemo(
    () =>
      computeNextCustomerCode(
        customers.map((c) => c.customerCode),
        rawCustomerPrefix,
        masterCustomerStartSeq,
        { includeYear: includeYearInCode, padLength: codePadLength }
      ),
    [customers, rawCustomerPrefix, masterCustomerStartSeq, includeYearInCode, codePadLength]
  );

  // Toast feedback
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage(msg);
    setToastType(type);
    setTimeout(() => setToastMessage(''), 4500);
  };

  // Excel Actions Dropdown & Bulk Import Modal State
  const [isExcelMenuOpen, setIsExcelMenuOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const excelMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (excelMenuRef.current && !excelMenuRef.current.contains(event.target as Node)) {
        setIsExcelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Excel Column Filter states (null = no filter on that column)
  const [excelFilters, setExcelFilters] = useState<{
    customerCode: string[] | null;
    companyName: string[] | null;
    location: string[] | null;
    primaryContact: string[] | null;
    gstin: string[] | null;
    currency: string[] | null;
  }>({
    customerCode: null,
    companyName: null,
    location: null,
    primaryContact: null,
    gstin: null,
    currency: null
  });

  // Sorting
  const [sortField, setSortField] = useState<string>('createdAt');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Extract distinct values with counts for Excel-style filter popovers
  const distinctCodeValues = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach(c => {
      const val = c.customerCode || 'N/A';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [customers]);

  const distinctCompanyValues = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach(c => {
      const val = c.companyName || 'Untitled';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [customers]);

  const distinctLocationValues = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach(c => {
      const city = c.billingAddress?.city?.trim();
      const state = c.billingAddress?.state?.trim();
      let loc = '(Not Specified)';
      if (city && state) loc = `${city}, ${state}`;
      else if (city) loc = city;
      else if (state) loc = state;
      map.set(loc, (map.get(loc) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [customers]);

  const distinctContactValues = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach(c => {
      const val = c.primaryContact?.name?.trim() || '(No Contact)';
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [customers]);

  const distinctGstinValues = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach(c => {
      const val = c.gstin?.trim() || (c.pan?.trim() ? `PAN: ${c.pan.trim()}` : '(Unregistered)');
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [customers]);

  const distinctCurrencyValues = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach(c => {
      const curr = c.currency || 'INR';
      const terms = c.paymentTerms || (c.creditPeriodDays ? `${c.creditPeriodDays}d` : 'Immediate');
      const val = `${curr} • ${terms}`;
      map.set(val, (map.get(val) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => a.value.localeCompare(b.value));
  }, [customers]);

  // Reset all filters
  const handleResetFilters = () => {
    setGlobalSearch('');
    setExcelFilters({
      customerCode: null,
      companyName: null,
      location: null,
      primaryContact: null,
      gstin: null,
      currency: null
    });
  };

  const isAnyFilterActive = useMemo(() => {
    return (
      globalSearch.trim() !== '' ||
      Object.values(excelFilters).some(val => val !== null)
    );
  }, [globalSearch, excelFilters]);

  // Filtered & Sorted Customer Data
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      // Global Search
      if (globalSearch.trim()) {
        const q = globalSearch.toLowerCase();
        const matchesGlobal =
          c.customerCode?.toLowerCase().includes(q) ||
          c.companyName?.toLowerCase().includes(q) ||
          c.gstin?.toLowerCase().includes(q) ||
          c.pan?.toLowerCase().includes(q) ||
          c.primaryContact?.name?.toLowerCase().includes(q) ||
          c.primaryContact?.email?.toLowerCase().includes(q) ||
          c.primaryContact?.mobile?.includes(q) ||
          c.billingAddress?.city?.toLowerCase().includes(q) ||
          c.billingAddress?.state?.toLowerCase().includes(q) ||
          c.briefAboutCustomerBusiness?.toLowerCase().includes(q) ||
          c.anyOtherInformation?.toLowerCase().includes(q);

        if (!matchesGlobal) return false;
      }

      // Column Filters (Excel Style Checklist matching)
      if (excelFilters.customerCode !== null) {
        const val = c.customerCode || 'N/A';
        if (!excelFilters.customerCode.includes(val)) return false;
      }

      if (excelFilters.companyName !== null) {
        const val = c.companyName || 'Untitled';
        if (!excelFilters.companyName.includes(val)) return false;
      }

      if (excelFilters.location !== null) {
        const city = c.billingAddress?.city?.trim();
        const state = c.billingAddress?.state?.trim();
        let loc = '(Not Specified)';
        if (city && state) loc = `${city}, ${state}`;
        else if (city) loc = city;
        else if (state) loc = state;
        if (!excelFilters.location.includes(loc)) return false;
      }

      if (excelFilters.primaryContact !== null) {
        const val = c.primaryContact?.name?.trim() || '(No Contact)';
        if (!excelFilters.primaryContact.includes(val)) return false;
      }

      if (excelFilters.gstin !== null) {
        const val = c.gstin?.trim() || (c.pan?.trim() ? `PAN: ${c.pan.trim()}` : '(Unregistered)');
        if (!excelFilters.gstin.includes(val)) return false;
      }

      if (excelFilters.currency !== null) {
        const curr = c.currency || 'INR';
        const terms = c.paymentTerms || (c.creditPeriodDays ? `${c.creditPeriodDays}d` : 'Immediate');
        const val = `${curr} • ${terms}`;
        if (!excelFilters.currency.includes(val)) return false;
      }

      return true;
    }).sort((a: any, b: any) => {
      let valA = a[sortField];
      let valB = b[sortField];

      if (sortField === 'location') {
        valA = `${a.billingAddress?.city || ''} ${a.billingAddress?.state || ''}`.trim();
        valB = `${b.billingAddress?.city || ''} ${b.billingAddress?.state || ''}`.trim();
      } else if (sortField === 'primaryContact') {
        valA = a.primaryContact?.name || '';
        valB = b.primaryContact?.name || '';
      } else if (sortField === 'gstin') {
        valA = a.gstin || a.pan || '';
        valB = b.gstin || b.pan || '';
      } else if (sortField === 'currency') {
        valA = a.currency || '';
        valB = b.currency || '';
      }

      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [customers, globalSearch, excelFilters, sortField, sortDirection]);

  // Modal States
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [selectedCustomerForPreview, setSelectedCustomerForPreview] = useState<Customer | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [isDeletingCustomer, setIsDeletingCustomer] = useState(false);

  // Form State - Streamlined Single Form
  const initialFormState = {
    customerCode: '',
    companyName: '',
    briefAboutCustomerBusiness: '',
    anyOtherInformation: '',
    currency: 'INR' as Customer['currency'],
    paymentTerms: '30% Advance, 60% Against Proforma, 10% Post Commissioning',
    creditPeriodDays: 30,
    creditLimitINR: 1000000,

    billingAddress: {
      addressLine1: '',
      addressLine2: '',
      city: '',
      state: 'Karnataka',
      stateCode: '29',
      pincode: '',
      country: 'India'
    },

    shippingAddress: {
      sameAsBilling: true,
      consigneeName: '',
      addressLine1: '',
      addressLine2: '',
      city: '',
      state: 'Karnataka',
      stateCode: '29',
      pincode: '',
      country: 'India'
    },

    primaryContact: {
      name: '',
      designation: 'Head of Purchase',
      department: 'Procurement',
      mobile: '',
      phone: '',
      email: ''
    },

    additionalContacts: [] as CustomerContactPerson[],

    gstin: '',
    pan: '',
    cin: '',
    tan: '',
    msmeRegistrationNo: '',

    bankDetails: {
      accountName: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      branchName: '',
      swiftCode: '',
      accountType: 'CURRENT' as 'CURRENT' | 'SAVINGS' | 'CASH_CREDIT' | 'OVERDRAFT'
    },

    notes: '',
    specialShippingInstructions: ''
  };

  const [formData, setFormData] = useState(initialFormState);
  const [isCodeManuallyEdited, setIsCodeManuallyEdited] = useState(false);

  // Keep auto-generated Customer Code in sync if governance prefix finishes loading after modal opens
  useEffect(() => {
    if (isFormModalOpen && !editingCustomerId && !isCodeManuallyEdited) {
      setFormData((prev) =>
        prev.customerCode === nextSuggestedCustomerCode
          ? prev
          : { ...prev, customerCode: nextSuggestedCustomerCode }
      );
    }
  }, [isFormModalOpen, editingCustomerId, isCodeManuallyEdited, nextSuggestedCustomerCode]);

  // Layer 3 Duplicate Detection: live check against existing customer codes (excluding self in EDIT mode)
  const isDuplicateCustomerCode = useMemo(() => {
    const clean = formData.customerCode.trim().toUpperCase();
    if (!clean) return false;
    return customers.some(
      (c) =>
        (c.customerCode || '').trim().toUpperCase() === clean &&
        c._id !== editingCustomerId &&
        c.id !== editingCustomerId
    );
  }, [formData.customerCode, customers, editingCustomerId]);

  // Open Add Modal — pre-fill collision-free next Customer Code from CRM Master prefix
  const handleOpenAdd = () => {
    setEditingCustomerId(null);
    setIsCodeManuallyEdited(false);
    setFormData({
      ...initialFormState,
      customerCode: nextSuggestedCustomerCode
    });
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (customer: Customer) => {
    setEditingCustomerId(customer._id);
    setIsCodeManuallyEdited(true);
    setFormData({
      customerCode: customer.customerCode || '',
      companyName: customer.companyName || '',
      briefAboutCustomerBusiness: customer.briefAboutCustomerBusiness || '',
      anyOtherInformation: customer.anyOtherInformation || '',
      currency: customer.currency || 'INR',
      paymentTerms: customer.paymentTerms || '30% Advance, 60% Against Proforma, 10% Post Commissioning',
      creditPeriodDays: customer.creditPeriodDays ?? 30,
      creditLimitINR: customer.creditLimitINR ?? 0,

      billingAddress: {
        addressLine1: customer.billingAddress?.addressLine1 || '',
        addressLine2: customer.billingAddress?.addressLine2 || '',
        city: customer.billingAddress?.city || '',
        state: customer.billingAddress?.state || 'Karnataka',
        stateCode: customer.billingAddress?.stateCode || '29',
        pincode: customer.billingAddress?.pincode || '',
        country: customer.billingAddress?.country || 'India'
      },

      shippingAddress: {
        sameAsBilling: customer.shippingAddress?.sameAsBilling ?? true,
        consigneeName: customer.shippingAddress?.consigneeName || '',
        addressLine1: customer.shippingAddress?.addressLine1 || '',
        addressLine2: customer.shippingAddress?.addressLine2 || '',
        city: customer.shippingAddress?.city || '',
        state: customer.shippingAddress?.state || 'Karnataka',
        stateCode: customer.shippingAddress?.stateCode || '29',
        pincode: customer.shippingAddress?.pincode || '',
        country: customer.shippingAddress?.country || 'India'
      },

      primaryContact: {
        name: customer.primaryContact?.name || '',
        designation: customer.primaryContact?.designation || '',
        department: customer.primaryContact?.department || '',
        mobile: customer.primaryContact?.mobile || '',
        phone: customer.primaryContact?.phone || '',
        email: customer.primaryContact?.email || ''
      },

      additionalContacts: customer.additionalContacts ? [...customer.additionalContacts] : [],

      gstin: customer.gstin || '',
      pan: customer.pan || '',
      cin: customer.cin || '',
      tan: customer.tan || '',
      msmeRegistrationNo: customer.msmeRegistrationNo || '',

      bankDetails: {
        accountName: customer.bankDetails?.accountName || '',
        bankName: customer.bankDetails?.bankName || '',
        accountNumber: customer.bankDetails?.accountNumber || '',
        ifscCode: customer.bankDetails?.ifscCode || '',
        branchName: customer.bankDetails?.branchName || '',
        swiftCode: customer.bankDetails?.swiftCode || '',
        accountType: customer.bankDetails?.accountType || 'CURRENT'
      },

      notes: customer.notes || '',
      specialShippingInstructions: customer.specialShippingInstructions || ''
    });
    setIsFormModalOpen(true);
  };

  // Open Preview Modal
  const handleOpenPreview = (customer: Customer) => {
    setSelectedCustomerForPreview(customer);
    setIsPreviewModalOpen(true);
  };

  // Copy helper
  const handleCopy = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    showToast(`${label} copied to clipboard!`, 'info');
  };

  // Sync Billing to Shipping Address
  const handleSyncBillingToShipping = () => {
    setFormData(prev => ({
      ...prev,
      shippingAddress: {
        ...prev.shippingAddress,
        sameAsBilling: true,
        addressLine1: prev.billingAddress.addressLine1,
        addressLine2: prev.billingAddress.addressLine2,
        city: prev.billingAddress.city,
        state: prev.billingAddress.state,
        stateCode: prev.billingAddress.stateCode,
        pincode: prev.billingAddress.pincode,
        country: prev.billingAddress.country
      }
    }));
    showToast('Shipping address synced with billing address', 'info');
  };

  // Dynamic Contact Persons helpers
  const handleAddContact = () => {
    setFormData(prev => ({
      ...prev,
      additionalContacts: [
        ...prev.additionalContacts,
        { name: '', designation: '', department: '', mobile: '', email: '', isPrimary: false }
      ]
    }));
  };

  const handleRemoveContact = (index: number) => {
    setFormData(prev => ({
      ...prev,
      additionalContacts: prev.additionalContacts.filter((_, i) => i !== index)
    }));
  };

  const handleUpdateContact = (index: number, field: keyof CustomerContactPerson, value: any) => {
    setFormData(prev => {
      const updated = [...prev.additionalContacts];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, additionalContacts: updated };
    });
  };

  // GSTIN change auto-extracts PAN & state code
  const handleGstinChange = (value: string) => {
    const val = value.toUpperCase().trim();
    let panExtracted = formData.pan;
    let stateCodeExtracted = formData.billingAddress.stateCode;

    if (val.length >= 2) {
      stateCodeExtracted = val.substring(0, 2);
    }
    if (val.length >= 12 && !formData.pan) {
      panExtracted = val.substring(2, 12);
    }

    setFormData(prev => ({
      ...prev,
      gstin: val,
      pan: panExtracted || prev.pan,
      billingAddress: {
        ...prev.billingAddress,
        stateCode: stateCodeExtracted || prev.billingAddress.stateCode
      }
    }));
  };

  // Save Customer (Create or Update)
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.companyName.trim()) {
      showToast('Company Name is required', 'error');
      return;
    }
    if (!formData.billingAddress.addressLine1.trim() || !formData.billingAddress.city.trim() || !formData.billingAddress.pincode.trim()) {
      showToast('Complete Billing Address (Line 1, City, PIN) is required', 'error');
      return;
    }
    if (!formData.primaryContact.name.trim() || !formData.primaryContact.mobile.trim() || !formData.primaryContact.email.trim()) {
      showToast('Primary Contact Person (Name, Mobile, Email) is required', 'error');
      return;
    }

    try {
      if (editingCustomerId) {
        await updateCustomer({ id: editingCustomerId, ...formData }).unwrap();
        showToast(`Customer "${formData.companyName}" updated successfully!`, 'success');
      } else {
        await createCustomer(formData).unwrap();
        showToast(`Customer "${formData.companyName}" registered successfully!`, 'success');
      }
      setIsFormModalOpen(false);
      refetch();
    } catch (err: any) {
      showToast(err.data?.message || err.message || 'Failed to save customer', 'error');
    }
  };

  // Delete Customer Confirmation Trigger
  const handleDeleteCustomer = (customer: Customer) => {
    setCustomerToDelete(customer);
  };

  const handleConfirmDeleteCustomer = async () => {
    if (!customerToDelete) return;
    setIsDeletingCustomer(true);

    try {
      await deleteCustomer(customerToDelete._id).unwrap();
      showToast(`Customer "${customerToDelete.companyName}" was deleted.`, 'info');
      setCustomerToDelete(null);
      refetch();
    } catch (err: any) {
      showToast(err.data?.message || err.message || "Couldn't delete customer right now. Please try again.", 'error');
    } finally {
      setIsDeletingCustomer(false);
    }
  };

  // Export to Excel / CSV
  const handleExportCsv = () => {
    if (filteredCustomers.length === 0) {
      showToast('No customer data to export.', 'info');
      return;
    }

    const headers = [
      'Customer Code',
      'Company Name',
      'Brief About Customer Business',
      'Any Other Information',
      'Currency',
      'GSTIN',
      'PAN',
      'CIN',
      'TAN',
      'MSME Reg No',
      'Primary Contact Person',
      'Contact Designation',
      'Department',
      'Mobile',
      'Phone',
      'Email',
      'Billing Address Line 1',
      'Billing Address Line 2',
      'Billing City',
      'Billing State',
      'Billing PIN',
      'Country',
      'Shipping Consignee',
      'Shipping Address Line 1',
      'Shipping City',
      'Shipping State',
      'Shipping PIN',
      'Bank Name',
      'Account Number',
      'IFSC Code',
      'Branch Name',
      'Payment Terms',
      'Credit Days',
      'Credit Limit INR'
    ];

    const rows = filteredCustomers.map(c => [
      `"${c.customerCode || ''}"`,
      `"${(c.companyName || '').replace(/"/g, '""')}"`,
      `"${(c.briefAboutCustomerBusiness || '').replace(/"/g, '""')}"`,
      `"${(c.anyOtherInformation || '').replace(/"/g, '""')}"`,
      `"${c.currency || 'INR'}"`,
      `"${c.gstin || ''}"`,
      `"${c.pan || ''}"`,
      `"${c.cin || ''}"`,
      `"${c.tan || ''}"`,
      `"${c.msmeRegistrationNo || ''}"`,
      `"${(c.primaryContact?.name || '').replace(/"/g, '""')}"`,
      `"${(c.primaryContact?.designation || '').replace(/"/g, '""')}"`,
      `"${(c.primaryContact?.department || '').replace(/"/g, '""')}"`,
      `"${c.primaryContact?.mobile || ''}"`,
      `"${c.primaryContact?.phone || ''}"`,
      `"${c.primaryContact?.email || ''}"`,
      `"${(c.billingAddress?.addressLine1 || '').replace(/"/g, '""')}"`,
      `"${(c.billingAddress?.addressLine2 || '').replace(/"/g, '""')}"`,
      `"${c.billingAddress?.city || ''}"`,
      `"${c.billingAddress?.state || ''}"`,
      `"${c.billingAddress?.pincode || ''}"`,
      `"${c.billingAddress?.country || 'India'}"`,
      `"${(c.shippingAddress?.consigneeName || '').replace(/"/g, '""')}"`,
      `"${(c.shippingAddress?.addressLine1 || '').replace(/"/g, '""')}"`,
      `"${c.shippingAddress?.city || ''}"`,
      `"${c.shippingAddress?.state || ''}"`,
      `"${c.shippingAddress?.pincode || ''}"`,
      `"${c.bankDetails?.bankName || ''}"`,
      `"${c.bankDetails?.accountNumber || ''}"`,
      `"${c.bankDetails?.ifscCode || ''}"`,
      `"${c.bankDetails?.branchName || ''}"`,
      `"${(c.paymentTerms || '').replace(/"/g, '""')}"`,
      c.creditPeriodDays ?? 30,
      c.creditLimitINR ?? 0
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `MH_Customers_Master_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${filteredCustomers.length} customers to CSV successfully!`, 'success');
  };

  // Download official CSV import template
  const handleDownloadSampleTemplate = () => {
    const csvContent =
      'Company Name,Primary Contact Person,Designation,Mobile,Email,Address Line 1,Address Line 2,City,State,PIN Code,Country,GSTIN,PAN,Bank Name,Account Number,IFSC Code,Currency,Payment Terms\n' +
      '"Bharat Heavy Electricals Ltd","K. S. Narayanan","Head of Sourcing","+91 9845012345","narayanan.ks@bhel.in","BHEL Industrial Complex, Piplani","Works Gate No. 3","Bhopal","Madhya Pradesh","462022","India","23AAACB1234A1Z5","AAACB1234A","State Bank of India","10982390192","SBIN0040182","INR","30% Advance, 60% Against Proforma, 10% Post Commissioning"\n' +
      '"Schneider Electric India Pvt Ltd","Deepak Verma","Senior Procurement Lead","+91 9876543210","deepak.verma@se.com","Plot 88A, Attibele Industrial Area","Near Toll Gate","Bengaluru","Karnataka","562107","India","29AAACS5678B1Z2","AAACS5678B","HDFC Bank","50200012345678","HDFC0001234","INR","Net 30 Days"\n' +
      '"Voltamp Transformers Limited","Alok Mehta","GM Procurement","+91 9825011223","alok.mehta@voltamptransformers.com","Makarpura Industrial Estate","Near GIDC Office","Vadodara","Gujarat","390014","India","24AAACV1234C1Z9","AAACV1234C","ICICI Bank","001205001928","ICIC0000012","INR","30% Advance, 70% Before Dispatch"\n';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'MH_Customer_Bulk_Import_Template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Customer import template downloaded successfully!', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-xl text-white text-xs sm:text-sm font-semibold shadow-2xl flex items-center space-x-2.5 animate-in fade-in slide-in-from-bottom-3 ${toastType === 'error'
              ? 'bg-red-600'
              : toastType === 'info'
                ? 'bg-slate-900'
                : 'bg-emerald-600'
            }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Unified In-Line Action Toolbar (Search Bar, Excel Actions, Filters, Reset, Add Customer) */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        {/* Left: Global In-Line Search Bar */}
        <div className="relative flex-1 min-w-[260px]">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search customers by company name, code, contact person, phone, email, GSTIN, city..."
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 font-medium"
          />
          {globalSearch && (
            <button
              onClick={() => setGlobalSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right: In-Line Actions (Excel Actions Dropdown, Filter Toggle, Reset, Add Customer) */}
        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {/* Excel Actions Dropdown Menu */}
          <div className="relative" ref={excelMenuRef}>
            <button
              type="button"
              onClick={() => setIsExcelMenuOpen(prev => !prev)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all cursor-pointer shadow-2xs"
              title="Excel Export, Import & Template Actions"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel Actions</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {isExcelMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 z-40 animate-in fade-in zoom-in-95 duration-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsExcelMenuOpen(false);
                    handleExportCsv();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-orange-600 flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-slate-400" />
                  <span>Export Customers (CSV)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsExcelMenuOpen(false);
                    setIsBulkImportOpen(true);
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
                    setIsExcelMenuOpen(false);
                    handleDownloadSampleTemplate();
                  }}
                  className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-orange-600 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-orange-500" />
                  <span>Download Sample Template</span>
                </button>
              </div>
            )}
          </div>

          {/* Reset Filters */}
          {isAnyFilterActive && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors cursor-pointer"
              title="Clear all active filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}

          {/* Add New Customer Primary CTA */}
          <button
            type="button"
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Modern Industrial Table with Exact Excel-Style Column Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-left text-xs text-slate-700 min-w-[950px]">
            {/* Header Row with Exact Excel-Style Column Filters */}
            <thead className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3.5 w-36">
                  <ExcelColumnFilter
                    title="Code"
                    columnKey="customerCode"
                    distinctValues={distinctCodeValues}
                    selectedValues={excelFilters.customerCode}
                    onFilterChange={(selected) => setExcelFilters(p => ({ ...p, customerCode: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field);
                      setSortDirection(dir);
                    }}
                  />
                </th>
                <th className="py-2.5 px-3.5">
                  <ExcelColumnFilter
                    title="Company / Customer Name"
                    columnKey="companyName"
                    distinctValues={distinctCompanyValues}
                    selectedValues={excelFilters.companyName}
                    onFilterChange={(selected) => setExcelFilters(p => ({ ...p, companyName: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field);
                      setSortDirection(dir);
                    }}
                  />
                </th>
                <th className="py-2.5 px-3.5">
                  <ExcelColumnFilter
                    title="Location"
                    columnKey="location"
                    distinctValues={distinctLocationValues}
                    selectedValues={excelFilters.location}
                    onFilterChange={(selected) => setExcelFilters(p => ({ ...p, location: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field);
                      setSortDirection(dir);
                    }}
                  />
                </th>
                <th className="py-2.5 px-3.5">
                  <ExcelColumnFilter
                    title="Primary Contact"
                    columnKey="primaryContact"
                    distinctValues={distinctContactValues}
                    selectedValues={excelFilters.primaryContact}
                    onFilterChange={(selected) => setExcelFilters(p => ({ ...p, primaryContact: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field);
                      setSortDirection(dir);
                    }}
                  />
                </th>
                <th className="py-2.5 px-3.5">
                  <ExcelColumnFilter
                    title="GSTIN / PAN"
                    columnKey="gstin"
                    distinctValues={distinctGstinValues}
                    selectedValues={excelFilters.gstin}
                    onFilterChange={(selected) => setExcelFilters(p => ({ ...p, gstin: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field);
                      setSortDirection(dir);
                    }}
                  />
                </th>
                <th className="py-2.5 px-3.5">
                  <ExcelColumnFilter
                    title="Currency & Terms"
                    columnKey="currency"
                    distinctValues={distinctCurrencyValues}
                    selectedValues={excelFilters.currency}
                    onFilterChange={(selected) => setExcelFilters(p => ({ ...p, currency: selected }))}
                    currentSortField={sortField}
                    currentSortDirection={sortDirection}
                    onSortChange={(field, dir) => {
                      setSortField(field);
                      setSortDirection(dir);
                    }}
                  />
                </th>
                <th className="py-2.5 px-3.5 text-right w-28 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-100 font-medium">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-orange-500 mb-2" />
                    <span>Loading customers directory...</span>
                  </td>
                </tr>
              ) : filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-800 font-bold text-sm">No customers found</p>
                    <p className="text-slate-500 text-xs mt-1">
                      {isAnyFilterActive
                        ? 'Try clearing your active filters or global search query.'
                        : 'Start by adding your first enterprise customer to the directory.'}
                    </p>
                    {isAnyFilterActive ? (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="mt-3 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 transition-colors cursor-pointer"
                      >
                        Reset All Filters
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleOpenAdd}
                        className="mt-3 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-orange-500 hover:bg-orange-600 transition-colors cursor-pointer"
                      >
                        + Register First Customer
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredCustomers.map(customer => {
                  return (
                    <tr
                      key={customer._id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Code */}
                      <td className="py-3 px-3.5">
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200 text-[11px]">
                          {customer.customerCode}
                        </span>
                      </td>

                      {/* Company Name */}
                      <td className="py-3 px-3.5">
                        <button
                          type="button"
                          onClick={() => handleOpenPreview(customer)}
                          className="font-bold text-slate-900 hover:text-orange-600 text-left transition-colors cursor-pointer"
                        >
                          {customer.companyName}
                        </button>
                      </td>

                      {/* Location */}
                      <td className="py-3 px-3.5">
                        <div className="flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <div className="flex flex-col text-xs">
                            <span className="font-semibold text-slate-800">
                              {customer.billingAddress?.city || '—'}, {customer.billingAddress?.state || '—'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              PIN: {customer.billingAddress?.pincode || '—'} • {customer.billingAddress?.country || 'India'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Primary Contact Person */}
                      <td className="py-3 px-3.5">
                        <div className="flex flex-col text-xs">
                          <span className="font-semibold text-slate-900">
                            {customer.primaryContact?.name || '—'}
                          </span>
                          {customer.primaryContact?.designation && (
                            <span className="text-[10px] text-slate-500">
                              {customer.primaryContact.designation}
                            </span>
                          )}
                          <div className="flex items-center gap-2 mt-0.5 text-[11px]">
                            {customer.primaryContact?.mobile && (
                              <a
                                href={`tel:${customer.primaryContact.mobile}`}
                                className="text-slate-600 hover:text-orange-600 inline-flex items-center gap-0.5"
                                title="Call Mobile"
                              >
                                <Phone className="w-3 h-3 text-slate-400" />
                                <span>{customer.primaryContact.mobile}</span>
                              </a>
                            )}
                            {customer.primaryContact?.email && (
                              <a
                                href={`mailto:${customer.primaryContact.email}`}
                                className="text-slate-400 hover:text-orange-600"
                                title="Send Email"
                              >
                                <Mail className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* GSTIN / PAN */}
                      <td className="py-3 px-3.5">
                        {customer.gstin ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-slate-800 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
                              {customer.gstin}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy(customer.gstin || '', 'GSTIN')}
                              className="text-slate-400 hover:text-slate-700 p-0.5 rounded"
                              title="Copy GSTIN"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs italic">Unregistered / SEZ</span>
                        )}
                        {customer.pan && (
                          <span className="text-[10px] text-slate-400 font-mono block mt-0.5">
                            PAN: {customer.pan}
                          </span>
                        )}
                      </td>

                      {/* Currency & Terms */}
                      <td className="py-3 px-3.5">
                        <div className="flex flex-col text-xs">
                          <span className="font-bold text-slate-900">
                            {customer.currency || 'INR'}
                            {customer.creditPeriodDays ? ` • ${customer.creditPeriodDays}d Credit` : ''}
                          </span>
                          <span className="text-[10px] text-slate-400 truncate max-w-[180px]" title={customer.paymentTerms}>
                            {customer.paymentTerms || 'Standard Terms'}
                          </span>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenPreview(customer)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer"
                            title="View Complete Profile Dossier"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(customer)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            title="Edit Customer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(customer)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete Customer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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

        {/* Server-Side Pagination Footer */}
        <TablePagination
          page={customerPage}
          pageSize={customerPageSize}
          total={totalCustomersCount}
          onPageChange={setCustomerPage}
          onPageSizeChange={(nextSize) => {
            setCustomerPageSize(nextSize);
            setCustomerPage(1);
          }}
          isFetching={isFetchingCustomers}
          itemLabel="customers"
        />
      </div>

      {/* ========================================================================= */}
      {/* ADD / EDIT CUSTOMER MODAL (WIDE EXPANSIVE MASTER FORM)                    */}
      {/* ========================================================================= */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-[96vw] xl:max-w-[1520px] 2xl:max-w-[1680px] my-auto max-h-[94vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Crisp White Header with Amber Top Accent Stripe */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between gap-3 shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                  {editingCustomerId ? 'Edit Customer Dossier' : 'Register New Enterprise Customer'}
                </h3>
                <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-50 text-red-600 border border-red-200">
                  * Required fields
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Container with Scrollable Canvas & Sticky Footer */}
            <form onSubmit={handleSubmitForm} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto bg-slate-50/70 p-5 sm:p-6 space-y-5">
                {/* 1. Company Information */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Company Information
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-4">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Customer Code <span className="text-slate-400 font-normal">(Prefix: {masterCustomerPrefix})</span>
                      </label>
                      <input
                        type="text"
                        placeholder={nextSuggestedCustomerCode}
                        value={formData.customerCode}
                        onChange={(e) => {
                          setIsCodeManuallyEdited(true);
                          setFormData(p => ({ ...p, customerCode: e.target.value.toUpperCase() }));
                        }}
                        className={`w-full px-3.5 py-2.5 border rounded-xl text-xs font-mono font-bold uppercase focus:outline-hidden focus:ring-2 transition-all ${
                          isDuplicateCustomerCode
                            ? 'border-red-400 bg-red-50/60 text-red-700 focus:border-red-500 focus:ring-red-500/20'
                            : 'bg-white border-slate-200 text-slate-900 focus:border-orange-500 focus:ring-orange-500/15'
                        }`}
                      />
                      {isDuplicateCustomerCode && (
                        <p className="mt-1 text-[11px] font-semibold text-red-600">
                          This customer code is already in use. Please enter a unique code.
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-8">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Company Legal Name<span className="text-red-500 font-bold ml-0.5">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Company legal name"
                        required
                        value={formData.companyName}
                        onChange={(e) => setFormData(p => ({ ...p, companyName: e.target.value }))}
                        className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                          !formData.companyName.trim() ? 'border-l-2 border-l-red-400' : ''
                        }`}
                      />
                    </div>

                    <div className="sm:col-span-6">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Brief About Customer Business
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Industry, products, or business overview"
                        value={formData.briefAboutCustomerBusiness}
                        onChange={(e) => setFormData(p => ({ ...p, briefAboutCustomerBusiness: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all resize-y"
                      />
                    </div>

                    <div className="sm:col-span-6">
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Any Other Information
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Additional notes or references"
                        value={formData.anyOtherInformation}
                        onChange={(e) => setFormData(p => ({ ...p, anyOtherInformation: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all resize-y"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Billing & Shipping Addresses (Side-by-Side on Wide Screens) */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  {/* Billing Address */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                    <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                      <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Billing / Registered Office Address
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Address Line 1 (Plot, Building, Street)<span className="text-red-500 font-bold ml-0.5">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Plot, building, street"
                          required
                          value={formData.billingAddress.addressLine1}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            billingAddress: { ...p.billingAddress, addressLine1: e.target.value }
                          }))}
                          className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                            !formData.billingAddress.addressLine1.trim() ? 'border-l-2 border-l-red-400' : ''
                          }`}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Address Line 2 (Area / Landmark)
                        </label>
                        <input
                          type="text"
                          placeholder="Area or landmark"
                          value={formData.billingAddress.addressLine2}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            billingAddress: { ...p.billingAddress, addressLine2: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          City<span className="text-red-500 font-bold ml-0.5">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="City"
                          required
                          value={formData.billingAddress.city}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            billingAddress: { ...p.billingAddress, city: e.target.value }
                          }))}
                          className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                            !formData.billingAddress.city.trim() ? 'border-l-2 border-l-red-400' : ''
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          State<span className="text-red-500 font-bold ml-0.5">*</span>
                        </label>
                        <input
                          type="text"
                          list="indian-states-list"
                          placeholder="State"
                          required
                          value={formData.billingAddress.state}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            billingAddress: { ...p.billingAddress, state: e.target.value }
                          }))}
                          className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                            !formData.billingAddress.state.trim() ? 'border-l-2 border-l-red-400' : ''
                          }`}
                        />
                        <datalist id="indian-states-list">
                          {INDIAN_STATES.map(s => <option key={s} value={s} />)}
                        </datalist>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          PIN / Postal Code<span className="text-red-500 font-bold ml-0.5">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="PIN / postal code"
                          required
                          value={formData.billingAddress.pincode}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            billingAddress: { ...p.billingAddress, pincode: e.target.value }
                          }))}
                          className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                            !formData.billingAddress.pincode.trim() ? 'border-l-2 border-l-red-400' : ''
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Shipping Address */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                          Consignee / Plant Shipping Address
                        </h4>
                      </div>

                      <button
                        type="button"
                        onClick={handleSyncBillingToShipping}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy From Billing</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Consignee Plant / Unit Name
                        </label>
                        <input
                          type="text"
                          placeholder="Plant or unit name"
                          value={formData.shippingAddress.consigneeName}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            shippingAddress: { ...p.shippingAddress, consigneeName: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Delivery Address Line 1
                        </label>
                        <input
                          type="text"
                          placeholder="Delivery street / gate"
                          value={formData.shippingAddress.addressLine1}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            shippingAddress: { ...p.shippingAddress, addressLine1: e.target.value, sameAsBilling: false }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Address Line 2 (Landmark / Gate)
                        </label>
                        <input
                          type="text"
                          placeholder="Landmark / receiving bay"
                          value={formData.shippingAddress.addressLine2}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            shippingAddress: { ...p.shippingAddress, addressLine2: e.target.value, sameAsBilling: false }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Delivery City
                        </label>
                        <input
                          type="text"
                          placeholder="City"
                          value={formData.shippingAddress.city}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            shippingAddress: { ...p.shippingAddress, city: e.target.value, sameAsBilling: false }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Delivery State
                        </label>
                        <input
                          type="text"
                          list="indian-states-list"
                          placeholder="State"
                          value={formData.shippingAddress.state}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            shippingAddress: { ...p.shippingAddress, state: e.target.value, sameAsBilling: false }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Delivery PIN Code
                        </label>
                        <input
                          type="text"
                          placeholder="PIN code"
                          value={formData.shippingAddress.pincode}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            shippingAddress: { ...p.shippingAddress, pincode: e.target.value, sameAsBilling: false }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Key Contact Persons */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Key Contact Persons
                    </h4>
                  </div>

                  {/* Primary Contact */}
                  <div className="p-4 rounded-2xl border border-orange-200/80 bg-orange-50/25 space-y-3.5">
                    <span className="text-xs font-extrabold text-slate-900 block">
                      Primary Purchase Contact<span className="text-red-500 font-bold ml-0.5">*</span>
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Full Name<span className="text-red-500 font-bold ml-0.5">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Contact name"
                          required
                          value={formData.primaryContact.name}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            primaryContact: { ...p.primaryContact, name: e.target.value }
                          }))}
                          className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                            !formData.primaryContact.name.trim() ? 'border-l-2 border-l-red-400' : ''
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Designation
                        </label>
                        <input
                          type="text"
                          placeholder="Designation"
                          value={formData.primaryContact.designation}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            primaryContact: { ...p.primaryContact, designation: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Department
                        </label>
                        <input
                          type="text"
                          placeholder="Department"
                          value={formData.primaryContact.department}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            primaryContact: { ...p.primaryContact, department: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Mobile Number<span className="text-red-500 font-bold ml-0.5">*</span>
                        </label>
                        <input
                          type="tel"
                          placeholder="Mobile number"
                          required
                          value={formData.primaryContact.mobile}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            primaryContact: { ...p.primaryContact, mobile: e.target.value }
                          }))}
                          className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                            !formData.primaryContact.mobile.trim() ? 'border-l-2 border-l-red-400' : ''
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Office Direct Phone
                        </label>
                        <input
                          type="tel"
                          placeholder="Office phone"
                          value={formData.primaryContact.phone}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            primaryContact: { ...p.primaryContact, phone: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Official Email Address<span className="text-red-500 font-bold ml-0.5">*</span>
                        </label>
                        <input
                          type="email"
                          placeholder="Email address"
                          required
                          value={formData.primaryContact.email}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            primaryContact: { ...p.primaryContact, email: e.target.value }
                          }))}
                          className={`w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all ${
                            !formData.primaryContact.email.trim() ? 'border-l-2 border-l-red-400' : ''
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Additional Contacts */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Additional Contacts (Accounts, Quality, Receiving)
                      </span>
                      <button
                        type="button"
                        onClick={handleAddContact}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-orange-600 bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Another Contact</span>
                      </button>
                    </div>

                    {formData.additionalContacts.map((contact, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                      >
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Name</label>
                          <input
                            type="text"
                            placeholder="Contact name"
                            value={contact.name}
                            onChange={(e) => handleUpdateContact(idx, 'name', e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Designation</label>
                          <input
                            type="text"
                            placeholder="Designation"
                            value={contact.designation}
                            onChange={(e) => handleUpdateContact(idx, 'designation', e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500"
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Mobile</label>
                          <input
                            type="tel"
                            placeholder="Mobile"
                            value={contact.mobile}
                            onChange={(e) => handleUpdateContact(idx, 'mobile', e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500"
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">Email</label>
                          <input
                            type="email"
                            placeholder="Email"
                            value={contact.email}
                            onChange={(e) => handleUpdateContact(idx, 'email', e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500"
                          />
                        </div>

                        <div className="sm:col-span-1 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => handleRemoveContact(idx)}
                            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                            title="Remove Contact"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. Statutory, GST & Bank Details */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Statutory, GST &amp; Bank Details
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        GSTIN No. <span className="text-slate-400 font-normal">(15)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={15}
                        placeholder="GSTIN"
                        value={formData.gstin}
                        onChange={(e) => handleGstinChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        PAN Number <span className="text-slate-400 font-normal">(10)</span>
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        placeholder="PAN"
                        value={formData.pan}
                        onChange={(e) => setFormData(p => ({ ...p, pan: e.target.value.toUpperCase() }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Corporate CIN No.
                      </label>
                      <input
                        type="text"
                        placeholder="CIN"
                        value={formData.cin}
                        onChange={(e) => setFormData(p => ({ ...p, cin: e.target.value.toUpperCase() }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        TAN No.
                      </label>
                      <input
                        type="text"
                        placeholder="TAN"
                        value={formData.tan}
                        onChange={(e) => setFormData(p => ({ ...p, tan: e.target.value.toUpperCase() }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        MSME / Udyam No.
                      </label>
                      <input
                        type="text"
                        placeholder="UDYAM number"
                        value={formData.msmeRegistrationNo}
                        onChange={(e) => setFormData(p => ({ ...p, msmeRegistrationNo: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>
                  </div>

                  {/* Bank Account Details */}
                  <div className="pt-3 border-t border-slate-100">
                    <span className="text-xs font-extrabold text-slate-800 block mb-3">
                      Bank Account Reconciliation Details
                    </span>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Beneficiary Account Name
                        </label>
                        <input
                          type="text"
                          placeholder="Account name"
                          value={formData.bankDetails.accountName}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            bankDetails: { ...p.bankDetails, accountName: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Bank Name
                        </label>
                        <input
                          type="text"
                          placeholder="Bank name"
                          value={formData.bankDetails.bankName}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            bankDetails: { ...p.bankDetails, bankName: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Account Number
                        </label>
                        <input
                          type="text"
                          placeholder="Account number"
                          value={formData.bankDetails.accountNumber}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            bankDetails: { ...p.bankDetails, accountNumber: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          IFSC Code
                        </label>
                        <input
                          type="text"
                          placeholder="IFSC code"
                          value={formData.bankDetails.ifscCode}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            bankDetails: { ...p.bankDetails, ifscCode: e.target.value.toUpperCase() }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold uppercase text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Branch Name
                        </label>
                        <input
                          type="text"
                          placeholder="Branch name"
                          value={formData.bankDetails.branchName}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            bankDetails: { ...p.bankDetails, branchName: e.target.value }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Swift / BIC Code
                        </label>
                        <input
                          type="text"
                          placeholder="SWIFT / BIC"
                          value={formData.bankDetails.swiftCode}
                          onChange={(e) => setFormData(p => ({
                            ...p,
                            bankDetails: { ...p.bankDetails, swiftCode: e.target.value.toUpperCase() }
                          }))}
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono uppercase text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 5. Commercial Terms & Notes */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-7 h-7 rounded-lg bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                      Commercial Terms &amp; Relationship Notes
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Billing Currency
                      </label>
                      <SmartSelect
                        value={formData.currency}
                        onChange={(e) => setFormData(p => ({ ...p, currency: e.target.value as any }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900 cursor-pointer"
                      >
                        <option value="INR">INR (₹ - Indian Rupee)</option>
                        <option value="USD">USD ($ - US Dollar)</option>
                        <option value="EUR">EUR (€ - Euro)</option>
                        <option value="GBP">GBP (£ - British Pound)</option>
                        <option value="JPY">JPY (¥ - Japanese Yen)</option>
                      </SmartSelect>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Credit Period (Days)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formData.creditPeriodDays}
                        onChange={(e) => setFormData(p => ({ ...p, creditPeriodDays: parseInt(e.target.value, 10) || 0 }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Credit Limit (₹ Amount)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={formData.creditLimitINR}
                        onChange={(e) => setFormData(p => ({ ...p, creditLimitINR: parseInt(e.target.value, 10) || 0 }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Standard Payment Terms
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Payment milestones & terms"
                        value={formData.paymentTerms}
                        onChange={(e) => setFormData(p => ({ ...p, paymentTerms: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all resize-y"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Special Packaging &amp; Shipping Instructions
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Packaging & dispatch instructions"
                        value={formData.specialShippingInstructions}
                        onChange={(e) => setFormData(p => ({ ...p, specialShippingInstructions: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all resize-y"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Internal Relationship Remarks
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Internal notes"
                        value={formData.notes}
                        onChange={(e) => setFormData(p => ({ ...p, notes: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-hidden focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 transition-all resize-y"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky Crisp White Footer Action Bar */}
              <div className="bg-white border-t border-slate-200 px-6 py-4 flex items-center justify-between gap-3 shrink-0">
                <div className="text-xs font-medium text-slate-500">
                  <span className="text-red-500 font-bold">*</span> Compulsory fields highlighted in red
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsFormModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={isCreating || isUpdating || isDuplicateCustomerCode}
                    className="flex items-center justify-center gap-1.5 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-bold rounded-xl shadow-xs shadow-orange-500/20 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {(isCreating || isUpdating) ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Saving Customer...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{editingCustomerId ? 'Update Customer Record' : 'Save Customer Record'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CUSTOMER PREVIEW DOSSIER MODAL (STANDARDIZED DESKTOP WIDTH: max-w-6xl xl:max-w-7xl) */}
      {/* ========================================================================= */}
      {isPreviewModalOpen && selectedCustomerForPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl xl:max-w-7xl my-6 max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header (Crisp White Header with Industrial Amber/Yellow Top Accent Stripe) */}
            <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-6 py-4 flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0 font-bold text-xs">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-slate-900 text-base font-extrabold tracking-tight">
                    {selectedCustomerForPreview.companyName}
                  </h3>
                  <span className="font-mono text-xs font-bold bg-orange-50 text-orange-700 border border-orange-200 px-2 py-0.5 rounded-lg">
                    {selectedCustomerForPreview.customerCode}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPreviewModalOpen(false);
                    handleOpenEdit(selectedCustomerForPreview);
                  }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
                >
                  <Edit className="w-3.5 h-3.5 text-slate-500" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPreviewModalOpen(false)}
                  className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Dossier Content */}
            <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5 text-xs text-slate-700">
              {/* Business Profile & Additional Information */}
              {(selectedCustomerForPreview.briefAboutCustomerBusiness || selectedCustomerForPreview.anyOtherInformation) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-orange-500" />
                      Brief About Customer Business
                    </span>
                    <p className="text-slate-700">
                      {selectedCustomerForPreview.briefAboutCustomerBusiness || '—'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-1.5">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-orange-500" />
                      Any Other Information
                    </span>
                    <p className="text-slate-700">
                      {selectedCustomerForPreview.anyOtherInformation || '—'}
                    </p>
                  </div>
                </div>
              )}

              {/* Addresses */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Billing */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-orange-500" />
                      Billing Address
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(
                        `${selectedCustomerForPreview.billingAddress?.addressLine1}, ${selectedCustomerForPreview.billingAddress?.city}, ${selectedCustomerForPreview.billingAddress?.state} - ${selectedCustomerForPreview.billingAddress?.pincode}`,
                        'Billing Address'
                      )}
                      className="text-slate-400 hover:text-slate-700 text-[10px] flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                  </div>

                  <p className="font-semibold text-slate-900">
                    {selectedCustomerForPreview.companyName}
                  </p>
                  <p className="text-slate-600">
                    {selectedCustomerForPreview.billingAddress?.addressLine1}
                    {selectedCustomerForPreview.billingAddress?.addressLine2 ? `, ${selectedCustomerForPreview.billingAddress.addressLine2}` : ''}
                  </p>
                  <p className="text-slate-700 font-medium">
                    {selectedCustomerForPreview.billingAddress?.city}, {selectedCustomerForPreview.billingAddress?.state} - {selectedCustomerForPreview.billingAddress?.pincode}
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    Country: {selectedCustomerForPreview.billingAddress?.country || 'India'}
                  </p>
                </div>

                {/* Shipping */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      Consignee / Plant Delivery Address
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(
                        `${selectedCustomerForPreview.shippingAddress?.addressLine1 || selectedCustomerForPreview.billingAddress?.addressLine1}, ${selectedCustomerForPreview.shippingAddress?.city || selectedCustomerForPreview.billingAddress?.city}, ${selectedCustomerForPreview.shippingAddress?.state || selectedCustomerForPreview.billingAddress?.state} - ${selectedCustomerForPreview.shippingAddress?.pincode || selectedCustomerForPreview.billingAddress?.pincode}`,
                        'Shipping Address'
                      )}
                      className="text-slate-400 hover:text-slate-700 text-[10px] flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </button>
                  </div>

                  <p className="font-semibold text-slate-900">
                    {selectedCustomerForPreview.shippingAddress?.consigneeName || selectedCustomerForPreview.companyName}
                  </p>
                  <p className="text-slate-600">
                    {selectedCustomerForPreview.shippingAddress?.addressLine1 || selectedCustomerForPreview.billingAddress?.addressLine1}
                    {selectedCustomerForPreview.shippingAddress?.addressLine2 ? `, ${selectedCustomerForPreview.shippingAddress.addressLine2}` : ''}
                  </p>
                  <p className="text-slate-700 font-medium">
                    {selectedCustomerForPreview.shippingAddress?.city || selectedCustomerForPreview.billingAddress?.city}, {selectedCustomerForPreview.shippingAddress?.state || selectedCustomerForPreview.billingAddress?.state} - {selectedCustomerForPreview.shippingAddress?.pincode || selectedCustomerForPreview.billingAddress?.pincode}
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    Country: {selectedCustomerForPreview.shippingAddress?.country || 'India'}
                  </p>
                </div>
              </div>

              {/* Contacts & Tax Compliance */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Contacts */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5 pb-1.5 border-b border-slate-100">
                    <Users className="w-3.5 h-3.5 text-orange-500" />
                    Key Contact Persons
                  </span>

                  <div className="p-2.5 rounded-lg bg-orange-50/30 border border-orange-100 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{selectedCustomerForPreview.primaryContact?.name}</span>
                      <span className="text-[10px] font-bold text-orange-600 bg-orange-100/60 px-1.5 py-0.2 rounded">
                        PRIMARY
                      </span>
                    </div>
                    <p className="text-slate-500 text-[11px]">
                      {selectedCustomerForPreview.primaryContact?.designation || 'Purchase Contact'} • {selectedCustomerForPreview.primaryContact?.department || 'Procurement'}
                    </p>
                    <div className="flex items-center gap-3 pt-1 text-slate-700">
                      <a
                        href={`tel:${selectedCustomerForPreview.primaryContact?.mobile}`}
                        className="inline-flex items-center gap-1 hover:text-orange-600"
                      >
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{selectedCustomerForPreview.primaryContact?.mobile}</span>
                      </a>
                      <a
                        href={`mailto:${selectedCustomerForPreview.primaryContact?.email}`}
                        className="inline-flex items-center gap-1 hover:text-orange-600"
                      >
                        <Mail className="w-3 h-3" />
                        <span>{selectedCustomerForPreview.primaryContact?.email}</span>
                      </a>
                    </div>
                  </div>

                  {selectedCustomerForPreview.additionalContacts && selectedCustomerForPreview.additionalContacts.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Additional Team Contacts
                      </span>
                      {selectedCustomerForPreview.additionalContacts.map((c, i) => (
                        <div key={i} className="text-xs p-2 rounded-lg bg-slate-50 border border-slate-200">
                          <span className="font-semibold text-slate-800">{c.name}</span>
                          {c.designation && <span className="text-slate-500 text-[11px]"> • {c.designation}</span>}
                          <div className="flex items-center gap-3 text-[11px] text-slate-600 mt-0.5">
                            {c.mobile && <span>Ph: {c.mobile}</span>}
                            {c.email && <span>Email: {c.email}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Tax & Bank */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5 pb-1.5 border-b border-slate-100">
                    <ShieldCheck className="w-3.5 h-3.5 text-orange-500" />
                    Statutory, Tax & Bank Details
                  </span>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">GSTIN</span>
                      <span className="font-mono font-bold text-slate-900">{selectedCustomerForPreview.gstin || 'Unregistered'}</span>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">PAN</span>
                      <span className="font-mono font-bold text-slate-900">{selectedCustomerForPreview.pan || '—'}</span>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Bank Name</span>
                      <span className="font-semibold text-slate-900">{selectedCustomerForPreview.bankDetails?.bankName || '—'}</span>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">IFSC Code</span>
                      <span className="font-mono font-bold text-slate-900">{selectedCustomerForPreview.bankDetails?.ifscCode || '—'}</span>
                    </div>

                    <div className="col-span-2 p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase block">Bank Account Number</span>
                        <span className="font-mono font-bold text-slate-900">{selectedCustomerForPreview.bankDetails?.accountNumber || '—'}</span>
                      </div>
                      {selectedCustomerForPreview.bankDetails?.accountNumber && (
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedCustomerForPreview.bankDetails?.accountNumber || '', 'Account Number')}
                          className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Copy Account Number"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Commercial Terms */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-orange-500" />
                  Commercial Agreement & Payment Terms
                </span>
                <p className="text-slate-700">
                  {selectedCustomerForPreview.paymentTerms || 'Standard machine order payment terms.'}
                </p>
                <div className="flex items-center gap-4 text-xs pt-1 text-slate-600">
                  <span>Credit Period: <strong className="text-slate-900">{selectedCustomerForPreview.creditPeriodDays ?? 30} Days</strong></span>
                  <span>Credit Limit: <strong className="text-slate-900 font-mono">₹{selectedCustomerForPreview.creditLimitINR?.toLocaleString('en-IN') || '0'}</strong></span>
                  <span>Currency: <strong className="text-slate-900">{selectedCustomerForPreview.currency || 'INR'}</strong></span>
                </div>
              </div>

              {/* Record Audit & Activity Trail (Created By & Last Updated By) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Created By
                      </span>
                      <span className="text-xs font-bold text-slate-900 block mt-0.5">
                        {selectedCustomerForPreview.createdBy?.name ||
                          selectedCustomerForPreview.createdByName ||
                          'System'}
                      </span>
                      {selectedCustomerForPreview.createdBy?.email && (
                        <span className="text-[11px] text-slate-500 block">
                          {selectedCustomerForPreview.createdBy.email}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      Created At
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                      {selectedCustomerForPreview.createdAt
                        ? new Date(selectedCustomerForPreview.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })
                        : '—'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Last Updated By
                      </span>
                      <span className="text-xs font-bold text-slate-900 block mt-0.5">
                        {selectedCustomerForPreview.updatedBy?.name ||
                          selectedCustomerForPreview.updatedByName ||
                          selectedCustomerForPreview.createdBy?.name ||
                          selectedCustomerForPreview.createdByName ||
                          'System'}
                      </span>
                      {(selectedCustomerForPreview.updatedBy?.email ||
                        selectedCustomerForPreview.createdBy?.email) && (
                          <span className="text-[11px] text-slate-500 block">
                            {selectedCustomerForPreview.updatedBy?.email ||
                              selectedCustomerForPreview.createdBy?.email}
                          </span>
                        )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-end gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      Last Updated At
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700 block mt-0.5">
                      {selectedCustomerForPreview.updatedAt
                        ? new Date(selectedCustomerForPreview.updatedAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsPreviewModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      <CustomerBulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        onSuccess={() => {
          setIsBulkImportOpen(false);
          refetch();
          showToast('Customer directory refreshed after bulk import!', 'success');
        }}
      />

      {/* Delete Customer Friendly Confirmation Modal */}
      <ConfirmModal
        isOpen={!!customerToDelete}
        onClose={() => setCustomerToDelete(null)}
        onConfirm={handleConfirmDeleteCustomer}
        title="Delete Customer Record?"
        message={`Are you sure you want to delete "${customerToDelete?.companyName}" (${customerToDelete?.customerCode})? Once removed, you won't be able to recover this record.`}
        confirmText="Yes, delete customer"
        cancelText="Keep it"
        variant="danger"
        isLoading={isDeletingCustomer}
      />
    </div>
  );
}
