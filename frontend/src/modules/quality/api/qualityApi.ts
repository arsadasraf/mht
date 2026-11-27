import { apiSlice } from '../../../store/apiSlice';

export const qualityApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getGateEntries: builder.query({
      query: (params) => ({
        url: '/quality/gate-entry',
        params
      }),
      providesTags: ['GateEntry']
    }),
    createGateEntry: builder.mutation({
      query: (body) => ({
        url: '/quality/gate-entry',
        method: 'POST',
        body
      }),
      invalidatesTags: ['GateEntry']
    }),
    getInspections: builder.query({
      query: (params) => ({
        url: '/quality/inspections',
        params
      }),
      providesTags: ['QcInspection']
    }),
    createInspection: builder.mutation({
      query: (body) => ({
        url: '/quality/inspections',
        method: 'POST',
        body
      }),
      invalidatesTags: ['QcInspection', 'GateEntry', 'Inventory', 'Allocation']
    }),
    getPendingGrnsForQc: builder.query<
      { success: boolean; count: number; grns: any[] },
      { search?: string } | void
    >({
      query: (params) => ({
        url: '/quality/inspections/pending-grns',
        params: params || undefined
      }),
      providesTags: ['QcInspection', 'GateEntry', 'Inventory']
    }),
    inspectGrn: builder.mutation<
      { success: boolean; message: string; grnQcStatus: string; inspections: any[]; scns: any[] },
      {
        grnId?: string;
        grnNumber?: string;
        inspectorRemarks?: string;
        lineResults: Array<{
          itemCode: string;
          itemName: string;
          uom?: string;
          unitRate?: number;
          receivedQty: number;
          approvedQty: number;
          rejectedQty: number;
          rejectionReason?: string;
          remarks?: string;
        }>;
      }
    >({
      query: (body) => ({
        url: '/quality/inspections/inspect-grn',
        method: 'POST',
        body
      }),
      invalidatesTags: ['QcInspection', 'GateEntry', 'Inventory', 'Allocation', 'PurchaseOrder']
    }),
    getScnRecords: builder.query<
      { success: boolean; count: number; scns: any[] },
      { status?: string; correctiveAction?: string; search?: string } | void
    >({
      query: (params) => ({
        url: '/quality/scn',
        params: params || undefined
      }),
      providesTags: ['QcInspection', 'Inventory']
    }),
    resolveScnCorrectiveAction: builder.mutation<
      { success: boolean; message: string; scn: any },
      {
        id: string;
        correctiveAction: 'RETURN_TO_VENDOR' | 'RETURN_FOR_REWORK' | 'DEVIATION';
        correctiveActionNotes?: string;
        autoCreateDocument?: boolean;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/quality/scn/${id}/corrective-action`,
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['QcInspection', 'Inventory', 'DeliveryChallan', 'PurchaseOrder']
    }),
    getProcessInspections: builder.query({
      query: (params) => ({
        url: '/quality/process',
        params
      }),
      providesTags: ['QcInspection']
    }),
    getPdiInspections: builder.query({
      query: (params) => ({
        url: '/quality/pdi',
        params
      }),
      providesTags: ['QcInspection']
    }),
    getQualityMasters: builder.query({
      query: (params) => ({
        url: '/quality/masters',
        params
      }),
      providesTags: ['QcInspection']
    })
  })
});

export const {
  useGetGateEntriesQuery,
  useCreateGateEntryMutation,
  useGetInspectionsQuery,
  useCreateInspectionMutation,
  useGetPendingGrnsForQcQuery,
  useInspectGrnMutation,
  useGetScnRecordsQuery,
  useResolveScnCorrectiveActionMutation,
  useGetProcessInspectionsQuery,
  useGetPdiInspectionsQuery,
  useGetQualityMastersQuery
} = qualityApi;
