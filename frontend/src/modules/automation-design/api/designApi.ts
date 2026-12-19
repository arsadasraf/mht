import { apiSlice } from '../../../store/apiSlice';
import { getActiveDesignApiBase } from '../context/DesignDisciplineContext';

export const automationDesignApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    automation_getDesignMasters: builder.query({
      query: (params) => ({
        url: `/automation-design/masters`,
        params
      }),
      providesTags: ['AutomationMaster']
    }),
    automation_saveDesignMasterItem: builder.mutation({
      query: (body) => ({
        url: `/automation-design/masters/item`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster', 'AutomationBom']
    }),
    automation_addDesignFileVersion: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/automation-design/masters/item/${id}/version`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster', 'AutomationDrawing']
    }),
    automation_deleteDesignMasterItem: builder.mutation({
      query: (id) => ({
        url: `/automation-design/masters/item/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_updateDesignMasterConfig: builder.mutation({
      query: (body) => ({
        url: `/automation-design/masters/config`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_getBoms: builder.query({
      query: (params) => ({
        url: `/automation-design/bom`,
        params
      }),
      providesTags: ['AutomationBom']
    }),
    automation_getBomByProject: builder.query({
      query: (projectId) => `/automation-design/bom/project/${projectId}`,
      providesTags: ['AutomationBom']
    }),
    automation_saveBom: builder.mutation({
      query: (body) => ({
        url: `/automation-design/bom`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_attachAssemblyToProject: builder.mutation({
      query: (body) => ({
        url: `/automation-design/bom/attach-assembly`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_attachDrawingToProject: builder.mutation({
      query: (body) => ({
        url: `/automation-design/bom/attach-drawing`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_removeAttachedDrawing: builder.mutation({
      query: (body) => ({
        url: `/automation-design/bom/remove-drawing`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_approveBom: builder.mutation({
      query: (projectId) => ({
        url: `/automation-design/bom/project/${projectId}/approve`,
        method: 'PATCH'
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_rejectBom: builder.mutation({
      query: ({ projectId, ...body }) => ({
        url: `/automation-design/bom/project/${projectId}/reject`,
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_requestFrozenBomChange: builder.mutation<
      any,
      { projectId: string; action: 'ADD' | 'REMOVE'; drawingId?: string; itemCode?: string; quantity?: number; note: string }
    >({
      query: ({ projectId, ...body }) => ({
        url: `/automation-design/bom/project/${projectId}/change-request`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_approveFrozenBomChange: builder.mutation<any, { projectId: string; requestId: string }>({
      query: ({ projectId, requestId }) => ({
        url: `/automation-design/bom/project/${projectId}/change-request/${requestId}/approve`,
        method: 'POST'
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_rejectFrozenBomChange: builder.mutation<any, { projectId: string; requestId: string; rejectionReason?: string }>({
      query: ({ projectId, requestId, rejectionReason }) => ({
        url: `/automation-design/bom/project/${projectId}/change-request/${requestId}/reject`,
        method: 'POST',
        body: { rejectionReason }
      }),
      invalidatesTags: ['AutomationBom', 'Project']
    }),
    automation_acknowledgeBomRevision: builder.mutation<
      any,
      { projectId: string; revisionCode: string; moduleKey: string; message?: string }
    >({
      query: ({ projectId, revisionCode, moduleKey, message }) => ({
        url: `/automation-design/bom/project/${encodeURIComponent(projectId)}/revisions/${encodeURIComponent(revisionCode)}/acknowledge`,
        method: 'POST',
        body: { moduleKey, ...(message !== undefined ? { message } : {}) }
      }),
      invalidatesTags: ['AutomationBom']
    }),
    automation_getDrawings: builder.query({
      query: (params) => ({
        url: `/automation-design/drawings`,
        params
      }),
      providesTags: ['AutomationDrawing']
    }),
    automation_registerDrawing: builder.mutation({
      query: (body) => ({
        url: `/automation-design/drawings`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationDrawing']
    }),
    automation_getDrawingViewUrl: builder.query({
      query: (id) => `/automation-design/drawings/${id}/view`
    }),
    automation_getEcos: builder.query({
      query: (params) => ({
        url: `/automation-design/eco`,
        params
      }),
      providesTags: ['AutomationEco']
    }),
    automation_createEco: builder.mutation({
      query: (body) => ({
        url: `/automation-design/eco`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationEco']
    }),
    automation_getDesignTeamUsers: builder.query<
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
      query: () => `/automation-design/masters/team`,
      providesTags: ['User', 'AutomationMaster']
    }),
    automation_createDesignTeamMember: builder.mutation<any, Record<string, any>>({
      query: (body) => ({
        url: `/automation-design/masters/team`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['User', 'AutomationMaster']
    }),
    automation_updateDesignTeamMember: builder.mutation<any, { id: string; body: Record<string, any> }>({
      query: ({ id, body }) => ({
        url: `/automation-design/masters/team/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['User', 'AutomationMaster']
    }),
    automation_deleteDesignTeamMember: builder.mutation<any, string>({
      query: (id) => ({
        url: `/automation-design/masters/team/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['User', 'AutomationMaster']
    }),
    automation_updateDesignTeamMembership: builder.mutation<any, { userId?: string; isInTeam?: boolean; activeTeamUserIds?: string[] }>({
      query: (body) => ({
        url: `/automation-design/masters/team-membership`,
        method: 'PATCH',
        body
      }),
      invalidatesTags: ['User', 'AutomationMaster']
    }),
    automation_getDesignCategories: builder.query<{ success: boolean; count: number; categories: any[] }, { itemType?: string; search?: string; isActive?: boolean; includeInactive?: boolean } | void>({
      query: (params) => ({
        url: `/automation-design/masters/categories`,
        params: params || {}
      }),
      providesTags: ['AutomationMaster']
    }),
    automation_createDesignCategory: builder.mutation({
      query: (body) => ({
        url: `/automation-design/masters/categories`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_updateDesignCategory: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/automation-design/masters/categories/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_deleteDesignCategory: builder.mutation({
      query: (id) => ({
        url: `/automation-design/masters/categories/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_getDesignComponentCategories: builder.query<
      { success: boolean; count: number; categories: any[] },
      { search?: string; includeInactive?: boolean; discipline?: string } | void
    >({
      query: (params) => ({
        url: `/automation-design/masters/component-categories`,
        params: params || {}
      }),
      providesTags: ['AutomationMaster']
    }),
    automation_createDesignComponentCategory: builder.mutation<any, { name: string; description?: string; isActive?: boolean }>({
      query: (body) => ({
        url: `/automation-design/masters/component-categories`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_updateDesignComponentCategory: builder.mutation<
      any,
      { id: string; name?: string; description?: string; isActive?: boolean }
    >({
      query: ({ id, ...body }) => ({
        url: `/automation-design/masters/component-categories/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_deleteDesignComponentCategory: builder.mutation<any, string>({
      query: (id) => ({
        url: `/automation-design/masters/component-categories/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_getFgItems: builder.query<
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
        url: `/automation-design/masters/fg`,
        params: params || {}
      }),
      providesTags: ['AutomationMaster']
    }),
    automation_getFgCatalog: builder.query<
      { success: boolean; count: number; total?: number; items: any[] },
      { search?: string; classification?: string; isActive?: boolean; discipline?: string; allDisciplines?: boolean } | void
    >({
      query: (params) => ({
        url: `/automation-design/masters/fg/catalog`,
        params: params || {}
      }),
      providesTags: ['AutomationMaster']
    }),
    automation_createFgItem: builder.mutation({
      query: (body) => ({
        url: `/automation-design/masters/fg`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_updateFgItem: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/automation-design/masters/fg/${id}`,
        method: 'PUT',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_createFgRevision: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/automation-design/masters/fg/${id}/revision`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_getFgRevisions: builder.query<{ success: boolean; count: number; revisions: any[] }, string>({
      query: (id) => `/automation-design/masters/fg/${id}/revisions`,
      providesTags: ['AutomationMaster']
    }),
    automation_deleteFgItem: builder.mutation({
      query: (id) => ({
        url: `/automation-design/masters/fg/${id}`,
        method: 'DELETE'
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_getFgWhereUsed: builder.query<
      {
        success: boolean;
        item: any;
        bomCheck: { isAttached: boolean; count: number; attachments: any[] };
        txCheck: { hasTransactions: boolean; count: number; summary: string; details: any };
      },
      string
    >({
      query: (id) => `/automation-design/masters/fg/${id}/where-used`,
      providesTags: ['AutomationMaster']
    }),
    automation_bulkImportFgItems: builder.mutation<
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
        url: `/automation-design/masters/fg/bulk-import`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_resolveOrCreateBomItems: builder.mutation<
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
        url: `/automation-design/masters/fg/resolve-or-create-bom-items`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationMaster']
    }),
    automation_uploadDirectToS3: builder.mutation<
      { success: boolean; key: string; url?: string; message?: string },
      { key: string; contentType?: string; base64Data: string; fileData?: string }
    >({
      query: (body) => ({
        url: '/s3/direct-upload',
        method: 'POST',
        body
      })
    }),
    automation_approveEco: builder.mutation({
      query: ({ id, approvalNotes }) => ({
        url: `/automation-design/eco/${id}/approve-freeze`,
        method: 'POST',
        body: { approvalNotes }
      }),
      invalidatesTags: ['AutomationEco', 'AutomationBom', 'Project']
    })
  })
});

export const useGetDesignMastersQuery = (automationDesignApi as any).useAutomation_getDesignMastersQuery;
export const useSaveDesignMasterItemMutation = (automationDesignApi as any).useAutomation_saveDesignMasterItemMutation;
export const useAddDesignFileVersionMutation = (automationDesignApi as any).useAutomation_addDesignFileVersionMutation;
export const useDeleteDesignMasterItemMutation = (automationDesignApi as any).useAutomation_deleteDesignMasterItemMutation;
export const useUpdateDesignMasterConfigMutation = (automationDesignApi as any).useAutomation_updateDesignMasterConfigMutation;
export const useGetBomsQuery = (automationDesignApi as any).useAutomation_getBomsQuery;
export const useGetBomByProjectQuery = (automationDesignApi as any).useAutomation_getBomByProjectQuery;
export const useSaveBomMutation = (automationDesignApi as any).useAutomation_saveBomMutation;
export const useAttachAssemblyToProjectMutation = (automationDesignApi as any).useAutomation_attachAssemblyToProjectMutation;
export const useAttachDrawingToProjectMutation = (automationDesignApi as any).useAutomation_attachDrawingToProjectMutation;
export const useRemoveAttachedDrawingMutation = (automationDesignApi as any).useAutomation_removeAttachedDrawingMutation;
export const useApproveBomMutation = (automationDesignApi as any).useAutomation_approveBomMutation;
export const useRejectBomMutation = (automationDesignApi as any).useAutomation_rejectBomMutation;
export const useRequestFrozenBomChangeMutation = (automationDesignApi as any).useAutomation_requestFrozenBomChangeMutation;
export const useApproveFrozenBomChangeMutation = (automationDesignApi as any).useAutomation_approveFrozenBomChangeMutation;
export const useRejectFrozenBomChangeMutation = (automationDesignApi as any).useAutomation_rejectFrozenBomChangeMutation;
export const useAcknowledgeBomRevisionMutation = (automationDesignApi as any).useAutomation_acknowledgeBomRevisionMutation;
export const useGetDrawingsQuery = (automationDesignApi as any).useAutomation_getDrawingsQuery;
export const useRegisterDrawingMutation = (automationDesignApi as any).useAutomation_registerDrawingMutation;
export const useGetDrawingViewUrlQuery = (automationDesignApi as any).useAutomation_getDrawingViewUrlQuery;
export const useGetEcosQuery = (automationDesignApi as any).useAutomation_getEcosQuery;
export const useCreateEcoMutation = (automationDesignApi as any).useAutomation_createEcoMutation;
export const useGetDesignTeamUsersQuery = (automationDesignApi as any).useAutomation_getDesignTeamUsersQuery;
export const useCreateDesignTeamMemberMutation = (automationDesignApi as any).useAutomation_createDesignTeamMemberMutation;
export const useUpdateDesignTeamMemberMutation = (automationDesignApi as any).useAutomation_updateDesignTeamMemberMutation;
export const useDeleteDesignTeamMemberMutation = (automationDesignApi as any).useAutomation_deleteDesignTeamMemberMutation;
export const useUpdateDesignTeamMembershipMutation = (automationDesignApi as any).useAutomation_updateDesignTeamMembershipMutation;
export const useGetDesignCategoriesQuery = (automationDesignApi as any).useAutomation_getDesignCategoriesQuery;
export const useCreateDesignCategoryMutation = (automationDesignApi as any).useAutomation_createDesignCategoryMutation;
export const useUpdateDesignCategoryMutation = (automationDesignApi as any).useAutomation_updateDesignCategoryMutation;
export const useDeleteDesignCategoryMutation = (automationDesignApi as any).useAutomation_deleteDesignCategoryMutation;
export const useGetDesignComponentCategoriesQuery = (automationDesignApi as any).useAutomation_getDesignComponentCategoriesQuery;
export const useCreateDesignComponentCategoryMutation = (automationDesignApi as any).useAutomation_createDesignComponentCategoryMutation;
export const useUpdateDesignComponentCategoryMutation = (automationDesignApi as any).useAutomation_updateDesignComponentCategoryMutation;
export const useDeleteDesignComponentCategoryMutation = (automationDesignApi as any).useAutomation_deleteDesignComponentCategoryMutation;
export const useGetFgItemsQuery = (automationDesignApi as any).useAutomation_getFgItemsQuery;
export const useGetFgCatalogQuery = (automationDesignApi as any).useAutomation_getFgCatalogQuery;
export const useCreateFgItemMutation = (automationDesignApi as any).useAutomation_createFgItemMutation;
export const useUpdateFgItemMutation = (automationDesignApi as any).useAutomation_updateFgItemMutation;
export const useCreateFgRevisionMutation = (automationDesignApi as any).useAutomation_createFgRevisionMutation;
export const useGetFgRevisionsQuery = (automationDesignApi as any).useAutomation_getFgRevisionsQuery;
export const useDeleteFgItemMutation = (automationDesignApi as any).useAutomation_deleteFgItemMutation;
export const useGetFgWhereUsedQuery = (automationDesignApi as any).useAutomation_getFgWhereUsedQuery;
export const useLazyGetFgWhereUsedQuery = (automationDesignApi as any).useLazyAutomation_getFgWhereUsedQuery;
export const useBulkImportFgItemsMutation = (automationDesignApi as any).useAutomation_bulkImportFgItemsMutation;
export const useResolveOrCreateBomItemsMutation = (automationDesignApi as any).useAutomation_resolveOrCreateBomItemsMutation;
export const useUploadDirectToS3Mutation = (automationDesignApi as any).useAutomation_uploadDirectToS3Mutation;
export const useApproveEcoMutation = (automationDesignApi as any).useAutomation_approveEcoMutation;
export const useGetAutomationBomsQuery = (automationDesignApi as any).useAutomation_getBomsQuery;
export const useGetAutomationFgItemsQuery = (automationDesignApi as any).useAutomation_getFgItemsQuery;
