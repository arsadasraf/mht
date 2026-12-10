'use client';

import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Download,
  X,
  Calendar,
  User,
  Layers,
  Building2,
  FileText,
  Clock,
  Loader2
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { addToast } from '../../../store/uiSlice';
import {
  useGetProjectByIdQuery,
  useApproveProjectMutation,
  useApproveProjectRevisionMutation,
  useRejectProjectRevisionMutation,
  useGetStageMastersQuery
} from '../api/projectApi';
import { useGetModuleGovernanceQuery } from '../../admin/api/adminApi';
import {
  getWorkOrderPdfTemplate,
  buildMachineD27Items,
  buildSparesModZ220Items
} from '../utils/workOrderPdfLayout';

interface ProjectApprovalPreviewModalProps {
  projectIdOrWo: string;
  initialProject?: any | null;
  onClose: () => void;
  onApproved?: (updatedProject: any) => void;
}

const formatDate = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const formatDeptLabel = (dept?: string): string => {
  if (!dept) return 'Project Setup';
  const map: Record<string, string> = {
    'project-setup': 'Project Setup',
    design: 'Design',
    purchase: 'Purchase',
    store: 'Store',
    quality: 'Quality',
    production: 'Production & Trial',
    'production-trial': 'Production & Trial',
    dispatch: 'Dispatch',
    'after-sales': 'After Sales'
  };
  const key = String(dept).toLowerCase().trim();
  return map[key] || dept.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

const getStageRemarksText = (m: any): string => {
  const parts: string[] = [];
  if (m?.notes && String(m.notes).trim()) {
    parts.push(String(m.notes).trim());
  }
  if (Array.isArray(m?.remarks) && m.remarks.length > 0) {
    m.remarks.forEach((r: any) => {
      const txt = typeof r === 'string' ? r.trim() : String(r?.text || '').trim();
      if (txt && !parts.includes(txt)) {
        parts.push(txt);
      }
    });
  }
  return parts.join(' • ');
};

const escapeHtml = (str?: string | null): string =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export default function ProjectApprovalPreviewModal({
  projectIdOrWo,
  initialProject = null,
  onClose,
  onApproved
}: ProjectApprovalPreviewModalProps) {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state: any) => state.auth?.user);
  const currentUserId = currentUser?.id || currentUser?._id || '';

  const [approvalRemark, setApprovalRemark] = useState('');

  // Always fetch fresh project + milestones from API on open
  const {
    data: freshData,
    isLoading: isLoadingFresh,
    isFetching: isFetchingFresh,
    refetch
  } = useGetProjectByIdQuery(projectIdOrWo, {
    skip: !projectIdOrWo,
    refetchOnMountOrArgChange: true
  });

  // Fetch Master Approval Authority from both Governance Settings & Stage Master Policy
  const { data: govData } = useGetModuleGovernanceQuery('project-setup');
  const { data: stageMastersData } = useGetStageMastersQuery({ includeInactive: true });

  const [approveProject, { isLoading: isApproving }] = useApproveProjectMutation();
  const [approveProjectRevision, { isLoading: isApprovingRevision }] = useApproveProjectRevisionMutation();
  const [rejectProjectRevision, { isLoading: isRejectingRevision }] = useRejectProjectRevisionMutation();

  const project = useMemo(() => {
    const p = freshData?.project || initialProject;
    if (!p) return null;
    const milestones = Array.isArray(freshData?.milestones)
      ? freshData.milestones
      : Array.isArray(p.milestones)
      ? p.milestones
      : [];
    return { ...p, milestones };
  }, [freshData, initialProject]);

  const milestones: any[] = useMemo(() => {
    const list = Array.isArray(project?.milestones) ? [...project.milestones] : [];
    return list.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  }, [project]);

  const isPendingApproval = project?.status === 'CREATED';
  const pendingRevision = project?.pendingRevision || project?.contractValue?.pendingRevision || null;
  const approvedRevisions: any[] = useMemo(() => {
    const list = Array.isArray(project?.revisions)
      ? project.revisions
      : Array.isArray(project?.contractValue?.revisions)
      ? project.contractValue.revisions
      : [];
    return list;
  }, [project]);

  const revisionApprovalAuthority = useMemo(() => {
    const revRule =
      govData?.config?.approvalPolicy?.workOrderRevision ||
      govData?.approvalPolicy?.workOrderRevision ||
      null;
    const revApproverIds: string[] = Array.isArray(revRule?.approverIds)
      ? revRule.approverIds.filter(Boolean)
      : [];
    const allowAll = Boolean(revRule) && (revRule.enabled === false || revRule.mode === 'ALL_USERS');
    if (allowAll) {
      return { canApprove: true, reason: '' };
    }
    if (revApproverIds.length === 0) {
      return {
        canApprove: false,
        reason:
          'No revision approver is configured yet. Assign approvers under Project Setup → Masters → Settings → Approval Workflow → Work Order Revision Approval.'
      };
    }
    const isAuthorized = Boolean(currentUserId && revApproverIds.includes(currentUserId));
    return {
      canApprove: isAuthorized,
      reason: isAuthorized
        ? ''
        : 'Only authorized approvers configured under Work Order Revision Approval can approve or reject this revision.'
    };
  }, [govData, currentUserId]);

  // Evaluate Master Approval Authority
  const approvalAuthority = useMemo(() => {
    const govRule = govData?.config?.approvalPolicy?.workOrderKickoff || govData?.approvalPolicy?.workOrderKickoff || null;
    const govApproverIds: string[] = Array.isArray(govRule?.approverIds)
      ? govRule.approverIds.filter(Boolean)
      : [];
    const masterPolicy = stageMastersData?.prefixLockPolicy || {};
    const legacyApproverIds: string[] = Array.isArray(masterPolicy.approverUserIds)
      ? masterPolicy.approverUserIds.filter(Boolean)
      : [];

    const combinedIds = Array.from(new Set([...govApproverIds, ...legacyApproverIds]));
    const allowAll =
      Boolean(govRule) &&
      (govRule.enabled === false || govRule.mode === 'ALL_USERS') &&
      legacyApproverIds.length === 0;

    const authorizedUsersList: Array<{ id?: string; name?: string }> = Array.isArray(masterPolicy.approverUsers)
      ? masterPolicy.approverUsers
      : [];
    const approverNames = authorizedUsersList.map((u) => u?.name).filter(Boolean).join(', ');

    if (allowAll) {
      return { canApprove: true, reason: '', approverNames: '' };
    }
    if (combinedIds.length === 0) {
      return {
        canApprove: false,
        reason: 'No approver is configured yet. Assign approval authority in Project Setup → Masters → Settings → Approval Workflow.',
        approverNames: ''
      };
    }
    const isAuthorized = Boolean(currentUserId && combinedIds.includes(currentUserId));
    return {
      canApprove: isAuthorized,
      reason: isAuthorized
        ? ''
        : approverNames
        ? `Only authorized approver(s) (${approverNames}) can approve this project.`
        : 'Only users with approval authority in Project Setup → Masters can approve this project.',
      approverNames
    };
  }, [govData, stageMastersData, currentUserId]);

  const handleConfirmApprove = async () => {
    if (!project) return;
    if (!approvalAuthority.canApprove) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'Approval Restricted',
          message: approvalAuthority.reason
        })
      );
      return;
    }

    try {
      const res = await approveProject({
        id: project.id || project._id || project.workOrderNumber,
        approvalRemark: approvalRemark.trim() || undefined
      }).unwrap();

      dispatch(
        addToast({
          type: 'success',
          title: 'Project Approved',
          message: `All set! ${project.workOrderNumber} is approved and released to its assigned stages.`
        })
      );
      setApprovalRemark('');
      await refetch();
      if (onApproved && res?.project) {
        onApproved(res.project);
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Approval Failed',
          message: err?.data?.message || 'We could not approve this project right now. Please try again.'
        })
      );
    }
  };

  const handleConfirmApproveRevision = async () => {
    if (!project || !pendingRevision) return;
    if (!revisionApprovalAuthority.canApprove) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'Revision Approval Restricted',
          message: revisionApprovalAuthority.reason
        })
      );
      return;
    }
    try {
      const res = await approveProjectRevision({
        id: project.id || project._id || project.workOrderNumber,
        approvalRemark: approvalRemark.trim() || undefined
      }).unwrap();
      dispatch(
        addToast({
          type: 'success',
          title: 'Revision Approved',
          message:
            res.message ||
            `All set! ${pendingRevision.revisionCode} is approved and revision alerts are now live across attached modules.`
        })
      );
      setApprovalRemark('');
      await refetch();
      if (onApproved && res?.project) {
        onApproved(res.project);
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Revision Approval Failed',
          message: err?.data?.message || 'We could not approve this revision right now. Please try again.'
        })
      );
    }
  };

  const handleConfirmRejectRevision = async () => {
    if (!project || !pendingRevision) return;
    if (!revisionApprovalAuthority.canApprove) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'Revision Action Restricted',
          message: revisionApprovalAuthority.reason
        })
      );
      return;
    }
    try {
      const res = await rejectProjectRevision({
        id: project.id || project._id || project.workOrderNumber,
        approvalRemark: approvalRemark.trim() || undefined
      }).unwrap();
      dispatch(
        addToast({
          type: 'info',
          title: 'Revision Rejected',
          message:
            res.message ||
            `${pendingRevision.revisionCode} was rejected. Previous approved Work Order remains active.`
        })
      );
      setApprovalRemark('');
      await refetch();
      if (onApproved && res?.project) {
        onApproved(res.project);
      }
    } catch (err: any) {
      dispatch(
        addToast({
          type: 'error',
          title: 'Action Failed',
          message: err?.data?.message || 'We could not reject this revision right now.'
        })
      );
    }
  };

  // Official Machine House Work Order PDF Sheet (A4 Landscape — Exact Corporate Format)
  const handleDownloadPdf = () => {
    if (!project) return;

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const logoUrl = `${origin}/branding/mh_logo_plate.png`;
    const isApproved = project.status !== 'CREATED';
    const approvedBy = project.approvedByName || project.contractValue?.approvedByName || '';
    const formatSheetDate = (dateStr?: string | null): string => {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return '';
      const day = String(d.getDate()).padStart(2, '0');
      const month = d.toLocaleDateString('en-GB', { month: 'short' });
      const yr = String(d.getFullYear()).slice(-2);
      return `${day}-${month}-${yr}`;
    };

    const poNumber = project.customerPoNumber || project.customerPoRef?.poNumber || '';
    const costCenter = project.costCenter || project.contractValue?.costCenter || 'Modification';
    const poReceiptDate = formatSheetDate(project.poReceiptDate || project.contractValue?.poReceiptDate);
    const preparedBy = project.createdByName || 'Project Lead';
    const releasedDate = isApproved
      ? formatSheetDate(project.approvedAt || project.contractValue?.approvedAt || project.startDate)
      : '';
    const techSpec = project.techSpec || project.contractValue?.techSpec || 'NA';
    const customerProjectName =
      project.customerCode && project.customerName
        ? `[${project.customerCode}] ${project.customerName}`
        : project.customerName || project.projectName || '';

    const timelineColCount = Math.max(milestones.length, 1);
    const timelineHeadersHtml =
      milestones.length > 0
        ? milestones
            .map(
              (m) => `
                <th class="tl-head">
                  ${escapeHtml(m.title || m.stageCode)}
                </th>
              `
            )
            .join('')
        : `<th class="tl-head" style="color:#64748b;">No Stages Assigned</th>`;

    const timelineCellsHtml =
      milestones.length > 0
        ? milestones
            .map((m) => {
              const target = formatSheetDate(m.projectedDate || m.baselineDate) || '—';
              const owner = m.assignedToUserName || '';
              const remarkText = getStageRemarksText(m);
              return `
                <td class="tl-cell">
                  <div class="tl-date">${escapeHtml(target)}</div>
                  ${owner ? `<div class="tl-owner">${escapeHtml(owner)}</div>` : ''}
                  ${remarkText ? `<div class="tl-remark">${escapeHtml(remarkText)}</div>` : ''}
                </td>
              `;
            })
            .join('')
        : `<td class="tl-cell" style="color:#94a3b8;">—</td>`;

    const pdfTemplate = getWorkOrderPdfTemplate(project);
    const isMachineD27 = pdfTemplate === 'MACHINE_D27';

    const itemsTableHtml = isMachineD27
      ? (() => {
          const d27Items = buildMachineD27Items(project);
          const rowsHtml = d27Items
            .map((item) => {
              const totalRows = 1 + item.specLines.length;
              const firstRow = `
                <tr>
                  <td rowspan="${totalRows}" style="text-align:center;vertical-align:middle;">${escapeHtml(String(item.slNo))}</td>
                  <td rowspan="${totalRows}" style="text-align:center;vertical-align:middle;">${escapeHtml(item.partId)}</td>
                  <td style="text-align:left;${item.specLines.length > 0 ? 'font-weight:700;' : ''}">${escapeHtml(item.headerLine)}</td>
                  <td rowspan="${totalRows}" style="text-align:center;vertical-align:middle;">${escapeHtml(String(item.qty))}</td>
                  <td rowspan="${totalRows}" style="text-align:center;vertical-align:middle;">${escapeHtml(item.unit)}</td>
                </tr>
              `;
              const subRows = item.specLines
                .map(
                  (line) => `
                <tr>
                  <td style="text-align:left;line-height:1.35;">${escapeHtml(line)}</td>
                </tr>
              `
                )
                .join('');
              return firstRow + subRows;
            })
            .join('');

          return `
            <table>
              <colgroup>
                <col style="width:7%" />
                <col style="width:18%" />
                <col style="width:55%" />
                <col style="width:10%" />
                <col style="width:10%" />
              </colgroup>
              <thead class="items-head">
                <tr>
                  <th>Sl. No.</th>
                  <th>Model Name</th>
                  <th>Description / Specification</th>
                  <th>Qty</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          `;
        })()
      : (() => {
          const z220Items = buildSparesModZ220Items(project);
          const rowsHtml = z220Items
            .map(
              (item) => `
              <tr>
                <td style="text-align:center;">${escapeHtml(String(item.slNo))}</td>
                <td style="text-align:center;">${escapeHtml(item.partId)}</td>
                <td style="text-align:center;">${escapeHtml(item.rev)}</td>
                <td style="text-align:center;white-space:pre-line;line-height:1.35;">${escapeHtml(item.description)}</td>
                <td style="text-align:center;">${escapeHtml(String(item.qty))}</td>
                <td style="text-align:center;">${escapeHtml(item.unit)}</td>
              </tr>
            `
            )
            .join('');

          return `
            <table>
              <colgroup>
                <col style="width:7%" />
                <col style="width:17%" />
                <col style="width:7%" />
                <col style="width:47%" />
                <col style="width:10%" />
                <col style="width:12%" />
              </colgroup>
              <thead class="items-head">
                <tr>
                  <th>Sl. No.</th>
                  <th>Model Name</th>
                  <th>Rev</th>
                  <th>Description / Specification</th>
                  <th>Qty</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
              </tbody>
            </table>
          `;
        })();

    const revisions: any[] = Array.isArray(project.revisions)
      ? project.revisions
      : Array.isArray(project.contractValue?.revisions)
      ? project.contractValue.revisions
      : [];

    const revisionRowsHtml =
      revisions.length > 0
        ? revisions
            .map(
              (rev, idx) => `
              <tr>
                <td style="text-align:center;">${rev.slNo || idx + 1}</td>
                <td style="text-align:center;font-weight:700;">${escapeHtml(rev.revisionCode || `REV-${idx + 1}`)}</td>
                <td>${escapeHtml(rev.description || '')}</td>
                <td style="text-align:center;">${escapeHtml(String(rev.qty || ''))}</td>
                <td style="text-align:center;">${escapeHtml(rev.unit || '')}</td>
                <td style="text-align:center;">${escapeHtml(formatSheetDate(rev.date))}</td>
                <td style="text-align:center;">${escapeHtml(rev.revisedBy || '')}</td>
                <td style="text-align:center;font-weight:700;">${escapeHtml(rev.approvedByName || '')}</td>
              </tr>
            `
            )
            .join('')
        : `
            <tr>
              <td style="height:22px;"></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
            </tr>
          `;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Work_Order_${escapeHtml(project.workOrderNumber || 'Sheet')}</title>
  <style>
    @page { size: A4 landscape; margin: 7mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: "Times New Roman", Times, Georgia, serif; font-size: 12px; }
    .sheet { width: 100%; min-height: 194mm; display: flex; flex-direction: column; justify-content: space-between; background: #ffffff; }
    .top-logo { padding: 4px 10px 6px 10px; }
    .top-logo img { height: 48px; width: auto; object-fit: contain; display: block; }
    .orange-banner { background: #F59223; border-top: 1px solid #000; border-bottom: 1px solid #000; text-align: center; padding: 4px 8px; font-size: 15px; font-weight: 700; color: #000; }
    .body-wrap { padding: 10px 12px 8px 12px; flex: 1; display: flex; flex-direction: column; gap: 10px; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    td, th { border: 1px solid #000; padding: 4px 6px; vertical-align: middle; font-size: 12px; color: #000; }
    .meta-label { text-align: right; font-weight: 400; }
    .meta-center { text-align: center; font-weight: 400; }
    .main-box { border: 1px solid #000; flex: 1; display: flex; flex-direction: column; justify-content: space-between; }
    .main-box table { border: none; }
    .main-box tr:first-child th, .main-box tr:first-child td { border-top: none; }
    .main-box th:first-child, .main-box td:first-child { border-left: none; }
    .main-box th:last-child, .main-box td:last-child { border-right: none; }
    .tl-head { text-align: center; font-weight: 400; padding: 5px 4px; line-height: 1.25; }
    .tl-cell { text-align: center; vertical-align: top; padding: 5px 4px; min-height: 44px; height: 46px; }
    .tl-date { font-weight: 700; font-size: 11px; }
    .tl-owner { font-size: 9.5px; color: #1e293b; margin-top: 2px; }
    .tl-remark { font-size: 9px; color: #334155; margin-top: 2px; font-style: italic; word-break: break-word; }
    .items-head th { text-align: center; font-weight: 700; padding: 4px 6px; }
    .items-spacer { flex: 1; min-height: 70px; }
    .rev-title { text-align: left; font-weight: 400; padding: 4px 6px; border-top: 1px solid #000; border-bottom: 1px solid #000; }
    .rev-table tr:last-child td { border-bottom: none; }
    .footer-bar { background: #F59223; border-top: 1px solid #000; padding: 6px 12px; display: flex; justify-content: space-between; align-items: flex-start; font-size: 11px; line-height: 1.35; color: #000; }
    .footer-right { text-align: right; }
    .footer-right a { color: #0b57d0; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="sheet">
    <div>
      <div class="top-logo">
        <img src="${logoUrl}" alt="Machine House Winding Technologies" />
      </div>
      <div class="orange-banner">Work Order</div>

      <div class="body-wrap">
        <!-- Upper Metadata & Sign-Off Block -->
        <table>
          <colgroup>
            <col style="width:24%" />
            <col style="width:21%" />
            <col style="width:23%" />
            <col style="width:19%" />
            <col style="width:13%" />
          </colgroup>
          <tbody>
            <tr>
              <td class="meta-label">Purchase Order Number</td>
              <td class="meta-center">${escapeHtml(poNumber)}</td>
              <td class="meta-center">Cost Center</td>
              <td colspan="2" class="meta-center" style="font-size:13px;">${escapeHtml(costCenter)}</td>
            </tr>
            <tr>
              <td class="meta-label">Purchase Order Receipt Date</td>
              <td class="meta-center">${escapeHtml(poReceiptDate)}</td>
              <td></td>
              <td class="meta-center">Name</td>
              <td class="meta-center">Signature</td>
            </tr>
            <tr>
              <td class="meta-label" style="padding:7px 6px;">Work Order Number</td>
              <td class="meta-center" style="padding:7px 6px;">${escapeHtml(project.workOrderNumber || '')}</td>
              <td class="meta-center" style="padding:7px 6px;">Prepared by</td>
              <td class="meta-center" style="padding:7px 6px;font-size:13px;">${escapeHtml(preparedBy)}</td>
              <td class="meta-center" style="padding:7px 6px;"></td>
            </tr>
            <tr>
              <td class="meta-label" style="padding:7px 6px;">Work Order Released Date</td>
              <td class="meta-center" style="padding:7px 6px;">${escapeHtml(releasedDate)}</td>
              <td class="meta-center" style="padding:7px 6px;">Approved by</td>
              <td class="meta-center" style="padding:7px 6px;font-size:13px;">${escapeHtml(isApproved ? approvedBy : 'Pending Approval')}</td>
              <td class="meta-center" style="padding:7px 6px;"></td>
            </tr>
          </tbody>
        </table>

        <!-- Tech Spec & Project Row -->
        <table>
          <colgroup>
            <col style="width:13%" />
            <col style="width:26%" />
            <col style="width:13%" />
            <col style="width:48%" />
          </colgroup>
          <tbody>
            <tr>
              <td class="meta-center">Tech Spec</td>
              <td class="meta-center" style="font-size:13px;">${escapeHtml(techSpec)}</td>
              <td class="meta-label">Project</td>
              <td class="meta-center">${escapeHtml(customerProjectName)}</td>
            </tr>
          </tbody>
        </table>

        <!-- Unified Project Timeline + Line Items + Revision Record Details -->
        <div class="main-box">
          <div>
            <!-- Project Timeline (D-27 shows "Project Timeline" header; Z-220 shows clean top bar) -->
            <table>
              <thead>
                <tr>
                  <th colspan="${timelineColCount}" style="text-align:center;font-weight:400;padding:4px 6px;height:24px;">
                    ${isMachineD27 ? 'Project Timeline' : ''}
                  </th>
                </tr>
                <tr>
                  ${timelineHeadersHtml}
                </tr>
              </thead>
              <tbody>
                <tr>
                  ${timelineCellsHtml}
                </tr>
              </tbody>
            </table>

            <!-- Line Items Table (Cost Center-Driven D-27 vs Z-220) -->
            ${itemsTableHtml}
          </div>

          <div class="items-spacer"></div>

          <!-- Revision Record Details -->
          <div>
            <div class="rev-title" style="font-weight:700;background:#f8fafc;">Revision Record Details</div>
            <table class="rev-table">
              <colgroup>
                <col style="width:6%" />
                <col style="width:8%" />
                <col style="width:38%" />
                <col style="width:7%" />
                <col style="width:7%" />
                <col style="width:10%" />
                <col style="width:12%" />
                <col style="width:12%" />
              </colgroup>
              <thead>
                <tr>
                  <th style="text-align:center;font-weight:400;">Sl. No.</th>
                  <th style="text-align:center;font-weight:400;">Rev</th>
                  <th style="text-align:center;font-weight:400;">Description</th>
                  <th style="text-align:center;font-weight:400;">Qty</th>
                  <th style="text-align:center;font-weight:400;">Unit</th>
                  <th style="text-align:center;font-weight:400;">Date</th>
                  <th style="text-align:center;font-weight:400;">Revised by</th>
                  <th style="text-align:center;font-weight:400;">Approved by</th>
                </tr>
              </thead>
              <tbody>
                ${revisionRowsHtml}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- Corporate Orange Footer -->
    <div class="footer-bar">
      <div>
        <div>#3 Muniyappa Building, Hommadevanahalli,</div>
        <div>Kempegowda Road, Basavanapura,</div>
        <div>Gottigere Post, Bangalore &ndash; 560083</div>
      </div>
      <div class="footer-right">
        <div>+91 98454 44962</div>
        <div><a href="mailto:marketing@machinehousetechnologies.com">marketing@machinehousetechnologies.com</a></div>
        <div><a href="http://www.machinehousewindingtechnologies.com/">www.machinehousewindingtechnologies.com</a></div>
      </div>
    </div>
  </div>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=1180,height=820');
    if (!printWin) {
      dispatch(
        addToast({
          type: 'warning',
          title: 'Popup Blocked',
          message: 'Please allow popups for this site so we can open the printable Landscape PDF sheet.'
        })
      );
      return;
    }
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl xl:max-w-6xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Crisp White Header with Amber Top Accent Stripe */}
        <div className="bg-white border-b border-slate-200 border-t-4 border-t-amber-400 px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-300/40 flex items-center justify-center shrink-0">
              <ShieldCheck size={19} />
            </div>
            <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
              <h3 className="text-slate-900 text-base font-extrabold tracking-tight truncate">
                {project?.workOrderNumber || projectIdOrWo}
              </h3>
              {project && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                    isPendingApproval
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {isPendingApproval ? <Clock size={12} /> : <CheckCircle2 size={12} />}
                  <span>{isPendingApproval ? 'Pending Approval' : 'Approved'}</span>
                </span>
              )}
              {isFetchingFresh && <Loader2 size={14} className="animate-spin text-orange-500" />}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!project}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs shadow-orange-500/20 transition-all cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-800 hover:bg-slate-100 p-1.5 rounded-xl transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-slate-50/50">
          {isLoadingFresh && !project ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs font-semibold">
              <Loader2 size={22} className="animate-spin text-orange-500" />
              <span>Loading project details...</span>
            </div>
          ) : !project ? (
            <div className="py-16 text-center text-xs text-slate-500">
              We couldn&apos;t load this project right now.
            </div>
          ) : (
            <>
              {/* Project Summary Strip */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Project Name
                  </span>
                  <div className="font-bold text-slate-900 mt-0.5">{project.projectName || '—'}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Building2 size={11} />
                    <span>Customer</span>
                  </span>
                  <div className="font-bold text-slate-900 mt-0.5">{project.customerName || '—'}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Customer PO Ref
                  </span>
                  <div className="font-mono font-bold text-orange-600 mt-0.5">
                    {project.customerPoNumber || 'Direct Order'}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Machine Model
                  </span>
                  <div className="font-bold text-slate-900 mt-0.5">{project.machineModel || '—'}</div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Start Date
                  </span>
                  <div className="font-mono font-bold text-slate-800 mt-0.5">
                    {formatDate(project.startDate || project.createdAt)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Calendar size={11} />
                    <span>Target Dispatch</span>
                  </span>
                  <div className="font-mono font-bold text-orange-600 mt-0.5">
                    {formatDate(project.targetDispatchDate || project.deliveryCommitmentDate)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Created By
                  </span>
                  <div className="font-bold text-slate-800 mt-0.5">
                    {project.createdByName || 'System'}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {formatDateTime(project.createdAt)}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Approved By
                  </span>
                  <div
                    className={`font-bold mt-0.5 ${
                      isPendingApproval ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {isPendingApproval
                      ? 'Pending Approval'
                      : project.approvedByName || project.contractValue?.approvedByName || 'Approved'}
                  </div>
                  {!isPendingApproval && (
                    <div className="text-[10px] font-mono text-slate-400">
                      {formatDateTime(project.approvedAt || project.contractValue?.approvedAt)}
                    </div>
                  )}
                </div>
              </div>

              {/* Assigned Stages with Target Date & Remarks */}
              <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers size={15} className="text-orange-500" />
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                      Assigned Stages &amp; Schedule
                    </h4>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-mono font-bold text-slate-700">
                    {milestones.length} {milestones.length === 1 ? 'stage' : 'stages'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                        <th className="py-2.5 px-3.5 w-10 text-center">#</th>
                        <th className="py-2.5 px-3.5">Stage</th>
                        <th className="py-2.5 px-3.5">Department</th>
                        <th className="py-2.5 px-3.5">Assigned To</th>
                        <th className="py-2.5 px-3.5">Target Date</th>
                        <th className="py-2.5 px-3.5">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {milestones.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400 font-medium">
                            No stages assigned to this project yet.
                          </td>
                        </tr>
                      ) : (
                        milestones.map((m, idx) => {
                          const remarkText = getStageRemarksText(m);
                          return (
                            <tr key={m.id || m._id || idx} className="hover:bg-slate-50/70">
                              <td className="py-3 px-3.5 text-center font-mono font-bold text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="py-3 px-3.5">
                                <div className="font-bold text-slate-900">{m.title || m.stageCode}</div>
                                <div className="text-[10px] font-mono text-slate-400">{m.stageCode}</div>
                              </td>
                              <td className="py-3 px-3.5">
                                <span className="inline-block px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-bold">
                                  {formatDeptLabel(m.departmentModule)}
                                </span>
                              </td>
                              <td className="py-3 px-3.5">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                                  <User size={12} className="text-slate-400 shrink-0" />
                                  <span>{m.assignedToUserName || m.leadRole || '—'}</span>
                                </span>
                              </td>
                              <td className="py-3 px-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                                {formatDate(m.projectedDate || m.baselineDate)}
                              </td>
                              <td className="py-3 px-3.5 text-slate-600 max-w-xs">
                                {remarkText ? (
                                  <span className="break-words">{remarkText}</span>
                                ) : (
                                  <span className="text-slate-300">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Project Notes / Saved Approval Remark */}
              {(project.notes || project.contractValue?.approvalRemark) && (
                <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-2 text-xs">
                  {project.notes && (
                    <div className="flex items-start gap-2">
                      <FileText size={14} className="text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-700 mr-1.5">Project Notes:</span>
                        <span className="text-slate-600">{project.notes}</span>
                      </div>
                    </div>
                  )}
                  {project.contractValue?.approvalRemark && (
                    <div className="flex items-start gap-2 pt-1.5 border-t border-slate-100">
                      <CheckCircle2 size={14} className="text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-bold text-emerald-800 mr-1.5">Approval Remark:</span>
                        <span className="text-slate-700">{project.contractValue.approvalRemark}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Pending Work Order Revision Review Section */}
              {pendingRevision && (
                <div className="bg-amber-50/80 border-2 border-amber-300 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldAlert size={16} className="text-amber-700 shrink-0" />
                      <h4 className="text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                        Pending Work Order Revision — {pendingRevision.revisionCode}
                      </h4>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-200/80 text-amber-900 text-[10px] font-extrabold">
                      Revised by {pendingRevision.revisedBy || 'User'} • {formatDateTime(pendingRevision.date)}
                    </span>
                  </div>

                  <div className="bg-white rounded-xl border border-amber-200 p-3 text-xs space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Revision Description
                    </span>
                    <p className="font-bold text-slate-900">{pendingRevision.description}</p>
                    <p className="text-[11px] text-slate-500">
                      Qty: <strong className="font-mono text-slate-700">{pendingRevision.qty || '1'}</strong> • Unit:{' '}
                      <strong className="text-slate-700">{pendingRevision.unit || 'Nos.'}</strong>
                    </p>
                  </div>

                  {Array.isArray(pendingRevision.changes) && pendingRevision.changes.length > 0 && (
                    <div className="bg-white rounded-xl border border-amber-200 overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-amber-100/60 border-b border-amber-200 text-[10px] font-extrabold text-amber-900 uppercase">
                            <th className="py-2 px-3">Field Changed</th>
                            <th className="py-2 px-3">Previous Value</th>
                            <th className="py-2 px-3">Proposed New Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-amber-100">
                          {pendingRevision.changes.map((ch: any, idx: number) => (
                            <tr key={idx}>
                              <td className="py-2 px-3 font-bold text-slate-800">{ch.label || ch.field}</td>
                              <td className="py-2 px-3 text-slate-500 line-through">{ch.from || '—'}</td>
                              <td className="py-2 px-3 font-bold text-emerald-700">{ch.to || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {!revisionApprovalAuthority.canApprove ? (
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-amber-300 text-xs text-amber-900 font-semibold">
                      <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>{revisionApprovalAuthority.reason}</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-900">
                        Revision Approval / Rejection Remark (Optional)
                      </label>
                      <input
                        type="text"
                        value={approvalRemark}
                        onChange={(e) => setApprovalRemark(e.target.value)}
                        placeholder="Add revision sign-off note..."
                        className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs text-slate-900 focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Approved Revision History Summary */}
              {approvedRevisions.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                      Revision Record History
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-mono font-bold text-amber-800">
                      {approvedRevisions.length} {approvedRevisions.length === 1 ? 'Revision' : 'Revisions'}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-extrabold text-slate-600 uppercase">
                          <th className="py-2 px-3">Rev</th>
                          <th className="py-2 px-3">Description</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Revised By</th>
                          <th className="py-2 px-3">Approved By</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {approvedRevisions.map((rev: any, idx: number) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-mono font-bold text-amber-800">
                              {rev.revisionCode || `REV-${idx + 1}`}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900">{rev.description}</td>
                            <td className="py-2 px-3 font-mono text-[11px] whitespace-nowrap">
                              {formatDate(rev.date)}
                            </td>
                            <td className="py-2 px-3">{rev.revisedBy || '—'}</td>
                            <td className="py-2 px-3 font-semibold text-emerald-700">
                              {rev.approvedByName || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Approval Action Section (When Pending Approval) */}
              {isPendingApproval && (
                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
                  {!approvalAuthority.canApprove ? (
                    <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                      <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
                      <span>{approvalAuthority.reason}</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        Approval Remark (Optional)
                      </label>
                      <input
                        type="text"
                        value={approvalRemark}
                        onChange={(e) => setApprovalRemark(e.target.value)}
                        placeholder="Add release note..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:border-orange-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="bg-white border-t border-slate-200 px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Close
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!project}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Download size={14} />
              <span>Download Landscape PDF</span>
            </button>

            {pendingRevision && (
              <>
                <button
                  type="button"
                  disabled={isRejectingRevision || !revisionApprovalAuthority.canApprove}
                  onClick={handleConfirmRejectRevision}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <X size={14} />
                  <span>{isRejectingRevision ? 'Rejecting...' : 'Reject Revision'}</span>
                </button>
                <button
                  type="button"
                  disabled={isApprovingRevision || !revisionApprovalAuthority.canApprove}
                  onClick={handleConfirmApproveRevision}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <CheckCircle2 size={15} />
                  <span>
                    {isApprovingRevision
                      ? 'Approving...'
                      : `Approve ${pendingRevision.revisionCode}`}
                  </span>
                </button>
              </>
            )}

            {isPendingApproval && (
              <button
                type="button"
                disabled={isApproving || !approvalAuthority.canApprove}
                onClick={handleConfirmApprove}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle2 size={15} />
                <span>{isApproving ? 'Approving...' : 'Confirm & Approve Project'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
