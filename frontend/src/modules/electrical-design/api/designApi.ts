import { apiSlice } from '../../../store/apiSlice';
import { getActiveDesignApiBase } from '../context/DesignDisciplineContext';

export const electricalDesignApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    electrical_getDesignMasters: builder.query({
      query: (params) => ({
        url: `/electrical-design/masters`,
        params
      }),
      providesTags: ['ElectricalMaster']
    }),
    electrical_saveDesignMasterItem: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/masters/item`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster', 'ElectricalBom']
    }),
    electrical_addDesignFileVersion: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/electrical-design/masters/item/${id}/version`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster', 'ElectricalDrawing']
    }),
    electrical_deleteDesignMasterItem: builder.mutation({
      query: (id) => ({
        url: `/electrical-design/masters/item/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_updateDesignMasterConfig: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/masters/config`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_getBoms: builder.query({
      query: (params) => ({
        url: `/electrical-design/bom`,
        params
      }),
      providesTags: ['ElectricalBom']
    }),
    electrical_getBomByProject: builder.query({
      query: (projectId) => `/electrical-design/bom/project/${projectId}`,
      providesTags: ['ElectricalBom']
    }),
    electrical_saveBom: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/bom`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_attachAssemblyToProject: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/bom/attach-assembly`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_attachDrawingToProject: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/bom/attach-drawing`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_removeAttachedDrawing: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/bom/remove-drawing`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_approveBom: builder.mutation({
      query: (projectId) => ({
        url: `/electrical-design/bom/project/${projectId}/approve`,
        method: 'PATCH'
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_rejectBom: builder.mutation({
      query: ({ projectId, ...body }) => ({
        url: `/electrical-design/bom/project/${projectId}/reject`,
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_requestFrozenBomChange: builder.mutation<
      any,
      { projectId: string; action: 'ADD' | 'REMOVE'; drawingId?: string; itemCode?: string; quantity?: number; note: string }
    >({
      query: ({ projectId, ...body }) => ({
        url: `/electrical-design/bom/project/${projectId}/change-request`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_approveFrozenBomChange: builder.mutation<any, { projectId: string; requestId: string }>({
      query: ({ projectId, requestId }) => ({
        url: `/electrical-design/bom/project/${projectId}/change-request/${requestId}/approve`,
        method: 'POST'
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_rejectFrozenBomChange: builder.mutation<any, { projectId: string; requestId: string; rejectionReason?: string }>({
      query: ({ projectId, requestId, rejectionReason }) => ({
        url: `/electrical-design/bom/project/${projectId}/change-request/${requestId}/reject`,
        method: 'POST',
        body: { rejectionReason }
      }),
      invalidatesTags: ['ElectricalBom', 'Project']
    }),
    electrical_acknowledgeBomRevision: builder.mutation<
      any,
      { projectId: string; revisionCode: string; moduleKey: string; message?: string }
    >({
      query: ({ projectId, revisionCode, moduleKey, message }) => ({
        url: `/electrical-design/bom/project/${encodeURIComponent(projectId)}/revisions/${encodeURIComponent(revisionCode)}/acknowledge`,
        method: 'POST',
        body: { moduleKey, ...(message !== undefined ? { message } : {}) }
      }),
      invalidatesTags: ['ElectricalBom']
    }),
    electrical_getDrawings: builder.query({
      query: (params) => ({
        url: `/electrical-design/drawings`,
        params
      }),
      providesTags: ['ElectricalDrawing']
    }),
    electrical_registerDrawing: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/drawings`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalDrawing']
    }),
    electrical_getDrawingViewUrl: builder.query({
      query: (id) => `/electrical-design/drawings/${id}/view`
    }),
    electrical_getEcos: builder.query({
      query: (params) => ({
        url: `/electrical-design/eco`,
        params
      }),
      providesTags: ['ElectricalEco']
    }),
    electrical_createEco: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/eco`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalEco']
    }),
    electrical_getDesignTeamUsers: builder.query<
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
      query: () => `/electrical-design/masters/team`,
      providesTags: ['User', 'ElectricalMaster']
    }),
    electrical_createDesignTeamMember: builder.mutation<any, Record<string, any>>({
      query: (body) => ({
        url: `/electrical-design/masters/team`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['User', 'ElectricalMaster']
    }),
    electrical_updateDesignTeamMember: builder.mutation<any, { id: string; body: Record<string, any> }>({
      query: ({ id, body }) => ({
        url: `/electrical-design/masters/team/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['User', 'ElectricalMaster']
    }),
    electrical_deleteDesignTeamMember: builder.mutation<any, string>({
      query: (id) => ({
        url: `/electrical-design/masters/team/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['User', 'ElectricalMaster']
    }),
    electrical_updateDesignTeamMembership: builder.mutation<any, { userId?: string; isInTeam?: boolean; activeTeamUserIds?: string[] }>({
      query: (body) => ({
        url: `/electrical-design/masters/team-membership`,
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['User', 'ElectricalMaster']
    }),
    electrical_getDesignCategories: builder.query<{ success: boolean; count: number; categories: any[] }, { itemType?: string; search?: string; isActive?: boolean; includeInactive?: boolean } | void>({
      query: (params) => ({
        url: `/electrical-design/masters/categories`,
        params: params || {}
      }),
      providesTags: ['ElectricalMaster']
    }),
    electrical_createDesignCategory: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/masters/categories`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_updateDesignCategory: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/electrical-design/masters/categories/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_deleteDesignCategory: builder.mutation({
      query: (id) => ({
        url: `/electrical-design/masters/categories/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_getDesignComponentCategories: builder.query<
      { success: boolean; count: number; categories: any[] },
      { search?: string; includeInactive?: boolean; discipline?: string } | void
    >({
      query: (params) => ({
        url: `/electrical-design/masters/component-categories`,
        params: params || {}
      }),
      providesTags: ['ElectricalMaster']
    }),
    electrical_createDesignComponentCategory: builder.mutation<any, { name: string; description?: string; isActive?: boolean }>({
      query: (body) => ({
        url: `/electrical-design/masters/component-categories`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_updateDesignComponentCategory: builder.mutation<
      any,
      { id: string; name?: string; description?: string; isActive?: boolean }
    >({
      query: ({ id, ...body }) => ({
        url: `/electrical-design/masters/component-categories/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_deleteDesignComponentCategory: builder.mutation<any, string>({
      query: (id) => ({
        url: `/electrical-design/masters/component-categories/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_getFgItems: builder.query<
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
        url: `/electrical-design/masters/fg`,
        params: params || {}
      }),
      providesTags: ['ElectricalMaster']
    }),
    electrical_getFgCatalog: builder.query<
      { success: boolean; count: number; total?: number; items: any[] },
      { search?: string; classification?: string; isActive?: boolean; discipline?: string; allDisciplines?: boolean } | void
    >({
      query: (params) => ({
        url: `/electrical-design/masters/fg/catalog`,
        params: params || {}
      }),
      providesTags: ['ElectricalMaster']
    }),
    electrical_createFgItem: builder.mutation({
      query: (body) => ({
        url: `/electrical-design/masters/fg`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_updateFgItem: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/electrical-design/masters/fg/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_createFgRevision: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/electrical-design/masters/fg/${id}/revision`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_getFgRevisions: builder.query<{ success: boolean; count: number; revisions: any[] }, string>({
      query: (id) => `/electrical-design/masters/fg/${id}/revisions`,
      providesTags: ['ElectricalMaster']
    }),
    electrical_deleteFgItem: builder.mutation({
      query: (id) => ({
        url: `/electrical-design/masters/fg/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_getFgWhereUsed: builder.query<
      {
        success: boolean;
        item: any;
        bomCheck: { isAttached: boolean; count: number; attachments: any[] };
        txCheck: { hasTransactions: boolean; count: number; summary: string; details: any };
      },
      string
    >({
      query: (id) => `/electrical-design/masters/fg/${id}/where-used`,
      providesTags: ['ElectricalMaster']
    }),
    electrical_bulkImportFgItems: builder.mutation<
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
        url: `/electrical-design/masters/fg/bulk-import`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_resolveOrCreateBomItems: builder.mutation<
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
        url: `/electrical-design/masters/fg/resolve-or-create-bom-items`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalMaster']
    }),
    electrical_uploadDirectToS3: builder.mutation<
      { success: boolean; key: string; url?: string; message?: string },
      { key: string; contentType?: string; base64Data: string; fileData?: string }
    >({
      query: (body) => ({
        url: '/s3/direct-upload',
        method: 'POST',
        body
      })
    }),
    electrical_approveEco: builder.mutation({
      query: ({ id, approvalNotes }) => ({
        url: `/electrical-design/eco/${id}/approve-freeze`,
        method: 'POST',
        body: { approvalNotes }
      }),
      invalidatesTags: ['ElectricalEco', 'ElectricalBom', 'Project']
    })
  })
});

export const useGetDesignMastersQuery = (electricalDesignApi as any).useElectrical_getDesignMastersQuery;
export const useSaveDesignMasterItemMutation = (electricalDesignApi as any).useElectrical_saveDesignMasterItemMutation;
export const useAddDesignFileVersionMutation = (electricalDesignApi as any).useElectrical_addDesignFileVersionMutation;
export const useDeleteDesignMasterItemMutation = (electricalDesignApi as any).useElectrical_deleteDesignMasterItemMutation;
export const useUpdateDesignMasterConfigMutation = (electricalDesignApi as any).useElectrical_updateDesignMasterConfigMutation;
export const useGetBomsQuery = (electricalDesignApi as any).useElectrical_getBomsQuery;
export const useGetBomByProjectQuery = (electricalDesignApi as any).useElectrical_getBomByProjectQuery;
export const useSaveBomMutation = (electricalDesignApi as any).useElectrical_saveBomMutation;
export const useAttachAssemblyToProjectMutation = (electricalDesignApi as any).useElectrical_attachAssemblyToProjectMutation;
export const useAttachDrawingToProjectMutation = (electricalDesignApi as any).useElectrical_attachDrawingToProjectMutation;
export const useRemoveAttachedDrawingMutation = (electricalDesignApi as any).useElectrical_removeAttachedDrawingMutation;
export const useApproveBomMutation = (electricalDesignApi as any).useElectrical_approveBomMutation;
export const useRejectBomMutation = (electricalDesignApi as any).useElectrical_rejectBomMutation;
export const useRequestFrozenBomChangeMutation = (electricalDesignApi as any).useElectrical_requestFrozenBomChangeMutation;
export const useApproveFrozenBomChangeMutation = (electricalDesignApi as any).useElectrical_approveFrozenBomChangeMutation;
export const useRejectFrozenBomChangeMutation = (electricalDesignApi as any).useElectrical_rejectFrozenBomChangeMutation;
export const useAcknowledgeBomRevisionMutation = (electricalDesignApi as any).useElectrical_acknowledgeBomRevisionMutation;
export const useGetDrawingsQuery = (electricalDesignApi as any).useElectrical_getDrawingsQuery;
export const useRegisterDrawingMutation = (electricalDesignApi as any).useElectrical_registerDrawingMutation;
export const useGetDrawingViewUrlQuery = (electricalDesignApi as any).useElectrical_getDrawingViewUrlQuery;
export const useGetEcosQuery = (electricalDesignApi as any).useElectrical_getEcosQuery;
export const useCreateEcoMutation = (electricalDesignApi as any).useElectrical_createEcoMutation;
export const useGetDesignTeamUsersQuery = (electricalDesignApi as any).useElectrical_getDesignTeamUsersQuery;
export const useCreateDesignTeamMemberMutation = (electricalDesignApi as any).useElectrical_createDesignTeamMemberMutation;
export const useUpdateDesignTeamMemberMutation = (electricalDesignApi as any).useElectrical_updateDesignTeamMemberMutation;
export const useDeleteDesignTeamMemberMutation = (electricalDesignApi as any).useElectrical_deleteDesignTeamMemberMutation;
export const useUpdateDesignTeamMembershipMutation = (electricalDesignApi as any).useElectrical_updateDesignTeamMembershipMutation;
export const useGetDesignCategoriesQuery = (electricalDesignApi as any).useElectrical_getDesignCategoriesQuery;
export const useCreateDesignCategoryMutation = (electricalDesignApi as any).useElectrical_createDesignCategoryMutation;
export const useUpdateDesignCategoryMutation = (electricalDesignApi as any).useElectrical_updateDesignCategoryMutation;
export const useDeleteDesignCategoryMutation = (electricalDesignApi as any).useElectrical_deleteDesignCategoryMutation;
export const useGetDesignComponentCategoriesQuery = (electricalDesignApi as any).useElectrical_getDesignComponentCategoriesQuery;
export const useCreateDesignComponentCategoryMutation = (electricalDesignApi as any).useElectrical_createDesignComponentCategoryMutation;
export const useUpdateDesignComponentCategoryMutation = (electricalDesignApi as any).useElectrical_updateDesignComponentCategoryMutation;
export const useDeleteDesignComponentCategoryMutation = (electricalDesignApi as any).useElectrical_deleteDesignComponentCategoryMutation;
export const useGetFgItemsQuery = (electricalDesignApi as any).useElectrical_getFgItemsQuery;
export const useGetFgCatalogQuery = (electricalDesignApi as any).useElectrical_getFgCatalogQuery;
export const useCreateFgItemMutation = (electricalDesignApi as any).useElectrical_createFgItemMutation;
export const useUpdateFgItemMutation = (electricalDesignApi as any).useElectrical_updateFgItemMutation;
export const useCreateFgRevisionMutation = (electricalDesignApi as any).useElectrical_createFgRevisionMutation;
export const useGetFgRevisionsQuery = (electricalDesignApi as any).useElectrical_getFgRevisionsQuery;
export const useDeleteFgItemMutation = (electricalDesignApi as any).useElectrical_deleteFgItemMutation;
export const useGetFgWhereUsedQuery = (electricalDesignApi as any).useElectrical_getFgWhereUsedQuery;
export const useLazyGetFgWhereUsedQuery = (electricalDesignApi as any).useLazyElectrical_getFgWhereUsedQuery;
export const useBulkImportFgItemsMutation = (electricalDesignApi as any).useElectrical_bulkImportFgItemsMutation;
export const useResolveOrCreateBomItemsMutation = (electricalDesignApi as any).useElectrical_resolveOrCreateBomItemsMutation;
export const useUploadDirectToS3Mutation = (electricalDesignApi as any).useElectrical_uploadDirectToS3Mutation;
export const useApproveEcoMutation = (electricalDesignApi as any).useElectrical_approveEcoMutation;
export const useGetElectricalBomsQuery = (electricalDesignApi as any).useElectrical_getBomsQuery;
export const useGetElectricalFgItemsQuery = (electricalDesignApi as any).useElectrical_getFgItemsQuery;
