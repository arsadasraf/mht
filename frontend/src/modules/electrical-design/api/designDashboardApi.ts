import { apiSlice } from '../../../store/apiSlice';
import { getActiveDesignApiBase } from '../context/DesignDisciplineContext';

export const electricalDashboardApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    electrical_getEngineerPerformance: builder.query<any, { projectId?: string; engineerId?: string; month?: string } | void>({
      query: (params) => ({
        url: `/electrical-design/dashboard/engineer-performance`,
        params: params || {}
      }),
      providesTags: ['ElectricalDashboard', 'Milestone']
    }),

    electrical_getActivityReports: builder.query<any, { projectId?: string } | void>({
      query: (params) => ({
        url: `/electrical-design/dashboard/activity-reports`,
        params: params || {}
      }),
      providesTags: ['ElectricalDashboard', 'ElectricalDrawing', 'ElectricalEco']
    }),

    electrical_getDocumentControl: builder.query<any, { projectId?: string; category?: string; search?: string } | void>({
      query: (params) => ({
        url: `/electrical-design/dashboard/document-control`,
        params: params || {}
      }),
      providesTags: ['ElectricalDashboard', 'ElectricalDrawing']
    }),

    electrical_releaseDrawing: builder.mutation<any, string>({
      query: (id) => ({
        url: `/electrical-design/dashboard/drawings/${id}/release`,
        method: 'POST'
      }),
      invalidatesTags: ['ElectricalDashboard', 'ElectricalDrawing']
    }),

    electrical_createDrawingRevision: builder.mutation<any, any>({
      query: (body) => ({
        url: `/electrical-design/dashboard/revisions`,
        method: 'POST',
        body
      }),
      invalidatesTags: ['ElectricalDashboard', 'ElectricalDrawing']
    })
  })
});

export const useGetEngineerPerformanceQuery = (electricalDashboardApi as any).useElectrical_getEngineerPerformanceQuery;
export const useGetActivityReportsQuery = (electricalDashboardApi as any).useElectrical_getActivityReportsQuery;
export const useGetDocumentControlQuery = (electricalDashboardApi as any).useElectrical_getDocumentControlQuery;
export const useReleaseDrawingMutation = (electricalDashboardApi as any).useElectrical_releaseDrawingMutation;
export const useCreateDrawingRevisionMutation = (electricalDashboardApi as any).useElectrical_createDrawingRevisionMutation;
