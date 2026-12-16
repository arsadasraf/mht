import { apiSlice } from '../../../store/apiSlice';
import { getActiveDesignApiBase } from '../context/DesignDisciplineContext';

export const automationDashboardApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    automation_getEngineerPerformance: builder.query<any, { projectId?: string; engineerId?: string; month?: string } | void>({
      query: (params) => ({
        url: `/automation-design/dashboard/engineer-performance`,
        params: params || {}
      }),
      providesTags: ['AutomationDashboard', 'Milestone']
    }),

    automation_getActivityReports: builder.query<any, { projectId?: string } | void>({
      query: (params) => ({
        url: `/automation-design/dashboard/activity-reports`,
        params: params || {}
      }),
      providesTags: ['AutomationDashboard', 'AutomationDrawing', 'AutomationEco']
    }),

    automation_getDocumentControl: builder.query<any, { projectId?: string; category?: string; search?: string } | void>({
      query: (params) => ({
        url: `/automation-design/dashboard/document-control`,
        params: params || {}
      }),
      providesTags: ['AutomationDashboard', 'AutomationDrawing']
    }),

    automation_releaseDrawing: builder.mutation<any, string>({
      query: (id) => ({
        url: `/automation-design/dashboard/drawings/${id}/release`,
        method: 'POST'
      }),
      invalidatesTags: ['AutomationDashboard', 'AutomationDrawing']
    }),

    automation_createDrawingRevision: builder.mutation<any, any>({
      query: (body) => ({
        url: `/automation-design/dashboard/revisions`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['AutomationDashboard', 'AutomationDrawing']
    })
  })
});

export const useGetEngineerPerformanceQuery = (automationDashboardApi as any).useAutomation_getEngineerPerformanceQuery;
export const useGetActivityReportsQuery = (automationDashboardApi as any).useAutomation_getActivityReportsQuery;
export const useGetDocumentControlQuery = (automationDashboardApi as any).useAutomation_getDocumentControlQuery;
export const useReleaseDrawingMutation = (automationDashboardApi as any).useAutomation_releaseDrawingMutation;
export const useCreateDrawingRevisionMutation = (automationDashboardApi as any).useAutomation_createDrawingRevisionMutation;
