import { apiSlice } from '../../../store/apiSlice';
import { getActiveDesignApiBase } from '../context/DesignDisciplineContext';

export const designApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getDesignMasters: builder.query({
      query: (params) => ({
        url: `/design/masters`,
        params
      }),
      providesTags: ['DesignMaster']
    }),
    saveDesignMasterItem: builder.mutation({
      query: (body) => ({
        url: `/design/masters/item`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster', 'Bom']
    }),
    addDesignFileVersion: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/design/masters/item/${id}/version`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster', 'Drawing']
    }),
    deleteDesignMasterItem: builder.mutation({
      query: (id) => ({
        url: `/design/masters/item/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['DesignMaster']
    }),
    updateDesignMasterConfig: builder.mutation({
      query: (body) => ({
        url: `/design/masters/config`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    getBoms: builder.query({
      query: (params) => ({
        url: `/design/bom`,
        params
      }),
      providesTags: ['Bom']
    }),
    getBomByProject: builder.query({
      query: (projectId) => `/design/bom/project/${projectId}`,
      providesTags: ['Bom']
    }),
    saveBom: builder.mutation({
      query: (body) => ({
        url: `/design/bom`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    attachAssemblyToProject: builder.mutation({
      query: (body) => ({
        url: `/design/bom/attach-assembly`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    attachDrawingToProject: builder.mutation({
      query: (body) => ({
        url: `/design/bom/attach-drawing`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    removeAttachedDrawing: builder.mutation({
      query: (body) => ({
        url: `/design/bom/remove-drawing`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    approveBom: builder.mutation({
      query: (projectId) => ({
        url: `/design/bom/project/${projectId}/approve`,
        method: 'PATCH'
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    rejectBom: builder.mutation({
      query: ({ projectId, ...body }) => ({
        url: `/design/bom/project/${projectId}/reject`,
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    requestFrozenBomChange: builder.mutation<
      any,
      { projectId: string; action: 'ADD' | 'REMOVE'; drawingId?: string; itemCode?: string; quantity?: number; note: string }
    >({
      query: ({ projectId, ...body }) => ({
        url: `/design/bom/project/${projectId}/change-request`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    approveFrozenBomChange: builder.mutation<any, { projectId: string; requestId: string }>({
      query: ({ projectId, requestId }) => ({
        url: `/design/bom/project/${projectId}/change-request/${requestId}/approve`,
        method: 'POST'
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    rejectFrozenBomChange: builder.mutation<any, { projectId: string; requestId: string; rejectionReason?: string }>({
      query: ({ projectId, requestId, rejectionReason }) => ({
        url: `/design/bom/project/${projectId}/change-request/${requestId}/reject`,
        method: 'POST',
        body: { rejectionReason }
      }),
      invalidatesTags: ['Bom', 'Project']
    }),
    acknowledgeBomRevision: builder.mutation<
      any,
      { projectId: string; revisionCode: string; moduleKey: string; message?: string }
    >({
      query: ({ projectId, revisionCode, moduleKey, message }) => ({
        url: `/design/bom/project/${encodeURIComponent(projectId)}/revisions/${encodeURIComponent(revisionCode)}/acknowledge`,
        method: 'POST',
        body: { moduleKey, ...(message !== undefined ? { message } : {}) }
      }),
      invalidatesTags: ['Bom']
    }),
    getDrawings: builder.query({
      query: (params) => ({
        url: `/design/drawings`,
        params
      }),
      providesTags: ['Drawing']
    }),
    registerDrawing: builder.mutation({
      query: (body) => ({
        url: `/design/drawings`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['Drawing']
    }),
    getDrawingViewUrl: builder.query({
      query: (id) => `/design/drawings/${id}/view`
    }),
    getEcos: builder.query({
      query: (params) => ({
        url: `/design/eco`,
        params
      }),
      providesTags: ['Eco']
    }),
    createEco: builder.mutation({
      query: (body) => ({
        url: `/design/eco`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['Eco']
    }),
    getDesignTeamUsers: builder.query<
      {
        success: boolean;
        count: number;
        activeTeamCount: number;
        members?: any[];
        users: any[];
        activeTeamMembers: any[];
      },
      void
    >({
      query: () => `/design/masters/team`,
      providesTags: ['User', 'DesignMaster']
    }),
    createDesignTeamMember: builder.mutation<any, Record<string, any>>({
      query: (body) => ({
        url: `/design/masters/team`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['User', 'DesignMaster']
    }),
    updateDesignTeamMember: builder.mutation<any, { id: string; body: Record<string, any> }>({
      query: ({ id, body }) => ({
        url: `/design/masters/team/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['User', 'DesignMaster']
    }),
    deleteDesignTeamMember: builder.mutation<any, string>({
      query: (id) => ({
        url: `/design/masters/team/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['User', 'DesignMaster']
    }),
    updateDesignTeamMembership: builder.mutation<any, { userId?: string; isInTeam?: boolean; activeTeamUserIds?: string[] }>({
      query: (body) => ({
        url: `/design/masters/team-membership`,
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['User', 'DesignMaster']
    }),
    getDesignCategories: builder.query<{ success: boolean; count: number; categories: any[] }, { itemType?: string; search?: string; isActive?: boolean; includeInactive?: boolean } | void>({
      query: (params) => ({
        url: `/design/masters/categories`,
        params: params || {}
      }),
      providesTags: ['DesignMaster']
    }),
    createDesignCategory: builder.mutation({
      query: (body) => ({
        url: `/design/masters/categories`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    updateDesignCategory: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/design/masters/categories/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    deleteDesignCategory: builder.mutation({
      query: (id) => ({
        url: `/design/masters/categories/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['DesignMaster']
    }),
    getDesignComponentCategories: builder.query<
      { success: boolean; count: number; categories: any[] },
      { search?: string; includeInactive?: boolean; discipline?: string } | void
    >({
      query: (params) => ({
        url: `/design/masters/component-categories`,
        params: params || {}
      }),
      providesTags: ['DesignMaster']
    }),
    createDesignComponentCategory: builder.mutation<any, { name: string; description?: string; isActive?: boolean }>({
      query: (body) => ({
        url: `/design/masters/component-categories`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    updateDesignComponentCategory: builder.mutation<
      any,
      { id: string; name?: string; description?: string; isActive?: boolean }
    >({
      query: ({ id, ...body }) => ({
        url: `/design/masters/component-categories/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    deleteDesignComponentCategory: builder.mutation<any, string>({
      query: (id) => ({
        url: `/design/masters/component-categories/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['DesignMaster']
    }),
    getFgItems: builder.query<
      {
        success: boolean;
        count: number;
        total?: number;
        page?: number;
        pages?: number;
        classificationCounts?: {
          ALL: number;
          COMPONENT: number;
          SUB_ASSEMBLY: number;
          ASSEMBLY: number;
        };
        seriesCounts?: Record<string, number>;
        items: any[];
      },
      {
        search?: string;
        classification?: string;
        series?: string;
        discipline?: string;
        allDisciplines?: boolean;
        category?: string;
        isActive?: boolean;
        page?: number;
        limit?: number;
        sortField?: string;
        sortDirection?: 'asc' | 'desc';
      } | void
    >({
      query: (params) => ({
        url: `/design/masters/fg`,
        params: params || {}
      }),
      providesTags: ['DesignMaster']
    }),
    getFgCatalog: builder.query<
      { success: boolean; count: number; total?: number; items: any[] },
      { search?: string; classification?: string; isActive?: boolean; discipline?: string; allDisciplines?: boolean } | void
    >({
      query: (params) => ({
        url: `/design/masters/fg/catalog`,
        params: params || {}
      }),
      providesTags: ['DesignMaster']
    }),
    createFgItem: builder.mutation({
      query: (body) => ({
        url: `/design/masters/fg`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    updateFgItem: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/design/masters/fg/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    createFgRevision: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/design/masters/fg/${id}/revision`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    getFgRevisions: builder.query<{ success: boolean; count: number; revisions: any[] }, string>({
      query: (id) => `/design/masters/fg/${id}/revisions`,
      providesTags: ['DesignMaster']
    }),
    deleteFgItem: builder.mutation({
      query: (id) => ({
        url: `/design/masters/fg/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['DesignMaster']
    }),
    getFgWhereUsed: builder.query<
      {
        success: boolean;
        item: any;
        bomCheck: { isAttached: boolean; count: number; attachments: any[] };
        txCheck: { hasTransactions: boolean; count: number; summary: string; details: any };
      },
      string
    >({
      query: (id) => `/design/masters/fg/${id}/where-used`,
      providesTags: ['DesignMaster']
    }),
    bulkImportFgItems: builder.mutation<
      {
        success: boolean;
        message: string;
        importedCount: number;
        skippedCount: number;
        skippedItems: Array<{ row: number; name: string; revision: string; reason: string }>;
        createdCategoriesCount?: number;
        createdCategories?: string[];
      },
      { items: any[] }
    >({
      query: (body) => ({
        url: `/design/masters/fg/bulk-import`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    resolveOrCreateBomItems: builder.mutation<
      {
        success: boolean;
        message: string;
        resolvedItems: Array<{
          status: 'MATCHED' | 'CREATED';
          itemType: 'FG';
          itemId: string;
          itemName: string;
          quantity: number;
          uom: string;
          description: string;
          revision: string;
          classification: string;
        }>;
        matchedCount: number;
        createdCount: number;
        skippedCount: number;
        skippedItems: Array<{ row: number; name: string; reason: string }>;
      },
      { parentName?: string; items: any[] }
    >({
      query: (body) => ({
        url: `/design/masters/fg/resolve-or-create-bom-items`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['DesignMaster']
    }),
    uploadDirectToS3: builder.mutation<
      { success: boolean; key: string; url?: string; message?: string },
      { key: string; contentType?: string; base64Data: string; fileData?: string }
    >({
      query: (body) => ({
        url: '/s3/direct-upload',
        method: 'POST',
        body
      })
    }),
    approveEco: builder.mutation({
      query: ({ id, approvalNotes }) => ({
        url: `/design/eco/${id}/approve-freeze`,
        method: 'POST',
        body: { approvalNotes }
      }),
      invalidatesTags: ['Eco', 'Bom', 'Project']
    })
  })
});

export const {
  useGetDesignMastersQuery,
  useSaveDesignMasterItemMutation,
  useAddDesignFileVersionMutation,
  useDeleteDesignMasterItemMutation,
  useUpdateDesignMasterConfigMutation,
  useGetBomByProjectQuery,
  useGetBomsQuery,
  useSaveBomMutation,
  useAttachAssemblyToProjectMutation,
  useAttachDrawingToProjectMutation,
  useRemoveAttachedDrawingMutation,
  useApproveBomMutation,
  useRejectBomMutation,
  useRequestFrozenBomChangeMutation,
  useApproveFrozenBomChangeMutation,
  useRejectFrozenBomChangeMutation,
  useAcknowledgeBomRevisionMutation,
  useGetDrawingsQuery,
  useRegisterDrawingMutation,
  useGetDrawingViewUrlQuery,
  useGetEcosQuery,
  useCreateEcoMutation,
  useApproveEcoMutation,
  useGetDesignTeamUsersQuery,
  useCreateDesignTeamMemberMutation,
  useUpdateDesignTeamMemberMutation,
  useDeleteDesignTeamMemberMutation,
  useUpdateDesignTeamMembershipMutation,
  useGetDesignCategoriesQuery,
  useCreateDesignCategoryMutation,
  useUpdateDesignCategoryMutation,
  useDeleteDesignCategoryMutation,
  useGetDesignComponentCategoriesQuery,
  useCreateDesignComponentCategoryMutation,
  useUpdateDesignComponentCategoryMutation,
  useDeleteDesignComponentCategoryMutation,
  useGetFgItemsQuery,
  useGetFgCatalogQuery,
  useCreateFgItemMutation,
  useUpdateFgItemMutation,
  useCreateFgRevisionMutation,
  useGetFgRevisionsQuery,
  useDeleteFgItemMutation,
  useGetFgWhereUsedQuery,
  useLazyGetFgWhereUsedQuery,
  useBulkImportFgItemsMutation,
  useResolveOrCreateBomItemsMutation,
  useUploadDirectToS3Mutation
} = designApi;
