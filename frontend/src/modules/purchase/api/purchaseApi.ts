import { apiSlice } from '../../../store/apiSlice';

export const purchaseApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getPurchaseOrders: builder.query({
      query: (params) => ({
        url: '/purchase/orders',
        params
      }),
      providesTags: ['PurchaseOrder']
    }),
    createPurchaseOrder: builder.mutation({
      query: (body) => ({
        url: '/purchase/orders',
        method: 'POST',
        body
      }),
      invalidatesTags: ['PurchaseOrder', 'Inventory', 'Quotation']
    }),
    calculateNetDemand: builder.query({
      query: (projectId) => `/purchase/orders/demand/${projectId}`,
      providesTags: ['PurchaseOrder', 'Inventory', 'Bom']
    }),
    getVendors: builder.query({
      query: (params) => ({
        url: '/purchase/vendors',
        params
      }),
      providesTags: ['Vendor']
    }),
    createVendor: builder.mutation({
      query: (body) => ({
        url: '/purchase/vendors',
        method: 'POST',
        body
      }),
      invalidatesTags: ['Vendor']
    }),
    updateVendor: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase/vendors/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['Vendor']
    }),
    deleteVendor: builder.mutation({
      query: (id) => ({
        url: `/purchase/vendors/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['Vendor']
    }),
    getPriceAgreements: builder.query({
      query: (params) => ({
        url: '/purchase/vendors/price-agreements',
        params
      }),
      providesTags: ['Vendor', 'PurchaseOrder']
    }),
    createVendorPriceAgreement: builder.mutation({
      query: (body) => ({
        url: '/purchase/vendors/price-agreements',
        method: 'POST',
        body
      }),
      invalidatesTags: ['Vendor', 'PurchaseOrder']
    }),
    updateVendorPriceAgreement: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase/vendors/price-agreements/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['Vendor', 'PurchaseOrder']
    }),
    deleteVendorPriceAgreement: builder.mutation({
      query: (id) => ({
        url: `/purchase/vendors/price-agreements/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['Vendor', 'PurchaseOrder']
    }),
    getPurchaseConfig: builder.query({
      query: () => '/purchase/vendors/config',
      providesTags: ['Vendor', 'PurchaseOrder']
    }),
    updatePurchaseConfig: builder.mutation({
      query: (body) => ({
        url: '/purchase/vendors/config',
        method: 'PUT',
        body
      }),
      invalidatesTags: ['Vendor', 'PurchaseOrder']
    }),
    getRfqs: builder.query({
      query: (params) => ({
        url: '/purchase/rfq',
        params
      }),
      providesTags: ['PurchaseOrder']
    }),
    getQuotations: builder.query({
      query: (params) => ({
        url: '/purchase/quotations',
        params
      }),
      providesTags: ['PurchaseOrder']
    }),
    getBills: builder.query({
      query: (params) => ({
        url: '/purchase/bills',
        params
      }),
      providesTags: ['PurchaseOrder']
    }),
    getPendingGrnsForBilling: builder.query({
      query: () => '/purchase/bills/grn-queue',
      providesTags: ['PurchaseOrder']
    }),
    getAllBillPayments: builder.query({
      query: () => '/purchase/bills/payments',
      providesTags: ['PurchaseOrder']
    }),
    createRfq: builder.mutation({
      query: (body) => ({
        url: '/purchase/rfq',
        method: 'POST',
        body
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    updateRfq: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase/rfq/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    deleteRfq: builder.mutation({
      query: (id) => ({
        url: `/purchase/rfq/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    createQuotation: builder.mutation({
      query: (body) => ({
        url: '/purchase/quotations',
        method: 'POST',
        body
      }),
      invalidatesTags: ['PurchaseOrder', 'Quotation']
    }),
    updateQuotation: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase/quotations/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['PurchaseOrder', 'Quotation']
    }),
    awardL1Quotation: builder.mutation({
      query: (id) => ({
        url: `/purchase/quotations/${id}/award-l1`,
        method: 'PATCH'
      }),
      invalidatesTags: ['PurchaseOrder', 'Quotation']
    }),
    deleteQuotation: builder.mutation({
      query: (id) => ({
        url: `/purchase/quotations/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['PurchaseOrder', 'Quotation']
    }),
    createBill: builder.mutation({
      query: (body) => ({
        url: '/purchase/bills',
        method: 'POST',
        body
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    approvePurchaseBill: builder.mutation({
      query: ({ id, action, rejectionReason }: { id: string; action: 'APPROVE' | 'REJECT'; rejectionReason?: string }) => ({
        url: `/purchase/bills/${id}/approve`,
        method: 'PATCH',
        body: { action, rejectionReason }
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    recordBillPayment: builder.mutation({
      query: ({ id, ...body }: { id: string; [key: string]: any }) => ({
        url: `/purchase/bills/${id}/payments`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    deleteBillPayment: builder.mutation({
      query: ({ id, paymentId }: { id: string; paymentId: string }) => ({
        url: `/purchase/bills/${id}/payments/${paymentId}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    approvePurchaseOrder: builder.mutation({
      query: ({ id }) => ({
        url: `/purchase/orders/${id}/approve`,
        method: 'PATCH'
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    updatePurchaseOrderStatus: builder.mutation({
      query: ({ id, status }) => ({
        url: `/purchase/orders/${id}/status`,
        method: 'PATCH',
        body: { status }
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    addPurchaseOrderComment: builder.mutation({
      query: ({ id, comment }) => ({
        url: `/purchase/orders/${id}/comments`,
        method: 'POST',
        body: { comment }
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    getPurchaseOrderGrnHistory: builder.query({
      query: (id) => `/purchase/orders/${id}/grn-history`,
      providesTags: ['PurchaseOrder']
    }),
    updatePurchaseOrder: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/purchase/orders/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    deletePurchaseOrder: builder.mutation({
      query: (id) => ({
        url: `/purchase/orders/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['PurchaseOrder']
    }),
    updatePurchaseItemMake: builder.mutation<
      { success: boolean; message: string; itemType: string; itemCode: string; make: string; syncedBomsCount?: number },
      { itemType: 'RM_BO' | 'FG'; itemId?: string; itemCode: string; itemName?: string; make: string; projectId?: string }
    >({
      query: (body) => ({
        url: '/purchase/vendors/item-make',
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['DesignMaster', 'Bom', 'Project', 'Vendor']
    }),
    updateMaterialPlanningItem: builder.mutation<
      {
        success: boolean;
        message: string;
        projectId: string;
        itemKey: string;
        tracking: {
          manualStatus?: string | null;
          autoRankAtOverride?: number | null;
          notes?: string;
          updatedByName?: string;
          updatedAt?: string;
        };
      },
      {
        projectId: string;
        itemCode: string;
        itemName?: string;
        discipline?: 'MECHANICAL' | 'ELECTRICAL' | 'AUTOMATION';
        manualStatus?: 'AUTO' | 'PENDING' | 'RFQ_RAISED' | 'PO_SENT' | 'COMPLETED';
        autoRankAtOverride?: number;
        notes?: string;
      }
    >({
      query: (body) => ({
        url: '/purchase/vendors/material-planning-item',
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['Bom', 'ElectricalBom', 'AutomationBom']
    }),
    uploadDirectToS3: builder.mutation<
      { success: boolean; key: string; url?: string; permanentUrl?: string; s3Url?: string; message?: string },
      { key: string; contentType?: string; base64Data: string; fileData?: string }
    >({
      query: (body) => ({
        url: '/s3/direct-upload',
        method: 'POST',
        body
      })
    })
  })
});

export const {
  useGetPurchaseOrdersQuery,
  useCreatePurchaseOrderMutation,
  useApprovePurchaseOrderMutation,
  useUpdatePurchaseOrderStatusMutation,
  useAddPurchaseOrderCommentMutation,
  useGetPurchaseOrderGrnHistoryQuery,
  useLazyGetPurchaseOrderGrnHistoryQuery,
  useUpdatePurchaseOrderMutation,
  useDeletePurchaseOrderMutation,
  useCalculateNetDemandQuery,
  useGetVendorsQuery,
  useCreateVendorMutation,
  useUpdateVendorMutation,
  useDeleteVendorMutation,
  useGetPriceAgreementsQuery,
  useCreateVendorPriceAgreementMutation,
  useUpdateVendorPriceAgreementMutation,
  useDeleteVendorPriceAgreementMutation,
  useGetPurchaseConfigQuery,
  useUpdatePurchaseConfigMutation,
  useUpdatePurchaseItemMakeMutation,
  useUpdateMaterialPlanningItemMutation,
  useUploadDirectToS3Mutation,
  useGetRfqsQuery,
  useGetQuotationsQuery,
  useGetBillsQuery,
  useGetPendingGrnsForBillingQuery,
  useGetAllBillPaymentsQuery,
  useCreateRfqMutation,
  useUpdateRfqMutation,
  useDeleteRfqMutation,
  useCreateQuotationMutation,
  useUpdateQuotationMutation,
  useAwardL1QuotationMutation,
  useDeleteQuotationMutation,
  useCreateBillMutation,
  useApprovePurchaseBillMutation,
  useRecordBillPaymentMutation,
  useDeleteBillPaymentMutation
} = purchaseApi;
