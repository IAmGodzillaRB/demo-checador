// hooks/useRoleSystem.ts
import { useMemo } from 'react';
import { User, UserRole, ROLE_PERMISSIONS } from '../types/User';

export const useRoleSystem = (user: User | null) => {
  return useMemo(() => {
    // Normalizar roles del usuario
    const getUserRoles = (): UserRole[] => {
      if (!user) return [];

      const normalizarRole = (raw: any): UserRole | null => {
        const r = (raw || '').toString().trim();
        if (!r) return null;
        const upper = r.toUpperCase();

        // Roles legacy / en mayúsculas desde Firebase
        if (upper === 'RRHH' || upper === 'HR' || upper === 'RECURSOS_HUMANOS' || upper === 'RECURSOS HUMANOS') {
          return 'recursos_humanos';
        }
        if (upper === 'ADMIN' || upper === 'ADMINISTRADOR' || upper === 'ADMINISTRACION' || upper === 'ADMINISTRACIÓN') {
          return 'administrador';
        }
        if (upper === 'JEFE' || upper === 'JEFE_DIRECTO' || upper === 'JEFE DIRECTO') {
          return 'jefe';
        }
        if (upper === 'DIRECCION' || upper === 'DIRECCIÓN' || upper === 'DIREC_GENERAL' || upper === 'DIRECTOR' || upper === 'DIRECTOR_GENERAL') {
          return 'direc_general';
        }

        // Roles ya en formato interno
        const lower = r.toLowerCase();
        const candidatos: Record<string, UserRole> = {
          administrador: 'administrador',
          jefe: 'jefe',
          recursos_humanos: 'recursos_humanos',
          editor: 'editor',
          usuario: 'usuario',
          usuario_campo: 'usuario_campo',
          admin: 'admin',
          direc_general: 'direc_general',
        };

        return candidatos[lower] ?? null;
      };

      if (Array.isArray(user.roles) && user.roles.length > 0) {
        const mapped = user.roles
          .map(normalizarRole)
          .filter((x): x is UserRole => !!x);
        return mapped.length > 0 ? mapped : ['usuario'];
      }
      
      // Fallback para compatibilidad
      if (user.roles && typeof user.roles === 'string') {
        const mapped = normalizarRole(user.roles);
        return mapped ? [mapped] : ['usuario'];
      }
      
      return ['usuario'];
    };

    const roles = getUserRoles();

    // Verificar permisos específicos
    const hasPermission = (permission: keyof typeof ROLE_PERMISSIONS.administrador): boolean => {
      return roles.some(role => {
        const rolePermissions = ROLE_PERMISSIONS[role];
        return rolePermissions?.[permission] || false;
      });
    };

    // Verificar roles específicos
    const hasRole = (role: UserRole): boolean => roles.includes(role);
    const hasAnyRole = (requiredRoles: UserRole[]): boolean => 
      requiredRoles.some(role => roles.includes(role));

    // Verificar si es admin (cualquier tipo)
    const isAdmin = hasAnyRole(['administrador', 'admin']);

    // Obtener rutas accesibles
    const getAccessibleRoutes = (): string[] => {
      const routes: string[] = [];
      
      // Mapeo de permisos a rutas
      const routePermissions = {
        '/dashboard': 'canViewDashboard',
        '/dashboard/users': 'canManageUsers',
        // Empresas visible para RRHH
        '/dashboard/empresas': 'canManageHR',
        '/dashboard/puestos': 'canManagePuestos',
        '/dashboard/locations': 'canManageLocations',
        '/dashboard/horarios': 'canManageSchedules',
        '/dashboard/asistencias': 'canManageAttendance',
        '/dashboard/attendance': 'canVerifyAttendance',
        '/dashboard/asistencia-campo': 'canVerifyFieldAttendance',
        '/dashboard/attendanceHistory': 'canViewAttendanceHistory',
        '/dashboard/employee-control': 'canManageCollaborators',
        '/dashboard/employee-control/:id/documentos': 'canManageCollaborators',
        // End users should NOT see permisos/vacaciones for now
        '/dashboard/permisos': 'canManageHR',
        '/dashboard/aprobar-permisos': 'canApprovePermissions', 
        '/dashboard/solicitudes-permisos': 'canApprovePermissions',
        '/dashboard/permisos-aprobados': 'canManageHR',
        '/dashboard/gestion-papeleria': 'canManageHR',
        '/dashboard/vacaciones': 'canRequestPermissions',
        '/dashboard/admin-vacaciones': 'canManageHR',
        '/dashboard/vacaciones-semana': 'canViewWeeklyAbsences',
        '/dashboard/asistencias-equipo': 'canViewTeamAttendance',
        
      } as const;

      Object.entries(routePermissions).forEach(([route, permission]) => {
        if (hasPermission(permission as keyof typeof ROLE_PERMISSIONS.administrador)) {
          routes.push(route);
        }
      });

      return routes;
    };

    // Verificar acceso a ruta específica
    const canAccessRoute = (route: string): boolean => {
      return getAccessibleRoutes().includes(route);
    };

    // Obtener items del menú accesibles
    const getMenuItems = () => {
      const allItems = [
        {
          key: 'dashboard',
          icon: 'DashboardOutlined',
          label: 'Dashboard',
          path: '/dashboard',
          permission: 'canViewDashboard' as const,
        },
        {
          key: 'empresas',
          icon: 'BankOutlined',
          label: 'Empresas',
          path: '/dashboard/empresas',
          permission: 'canManageHR' as const,
        },
        {
          key: 'users',
          icon: 'UserOutlined',
          label: 'Usuarios',
          path: '/dashboard/users',
          permission: 'canManageUsers' as const,
        },
        {
          key: 'puestos',
          icon: 'BankOutlined',
          label: 'Puestos',
          path: '/dashboard/puestos',
          permission: 'canManagePuestos' as const,
        },
        {
          key: 'locations',
          icon: 'EnvironmentOutlined',
          label: 'Ubicaciones',
          path: '/dashboard/locations',
          permission: 'canManageLocations' as const,
        },
        {
          key: 'horarios',
          icon: 'ScheduleOutlined',
          label: 'Horarios',
          path: '/dashboard/horarios',
          permission: 'canManageSchedules' as const,
        },
        {
          key: 'asistencias',
          icon: 'CheckCircleOutlined',
          label: 'Control de Asistencias',
          path: '/dashboard/asistencias',
          permission: 'canManageAttendance' as const,
        },
        {
          key: 'attendance',
          icon: 'CheckCircleOutlined',
          label: 'Verificar Asistencia',
          path: '/dashboard/attendance',
          permission: 'canVerifyAttendance' as const,
        },
        {
          key: 'asistenciaCampo',
          icon: 'CheckCircleOutlined',
          label: 'Asistencia Campo',
          path: '/dashboard/asistencia-campo',
          permission: 'canVerifyFieldAttendance' as const,
        },
        {
          key: 'attendanceHistory',
          icon: 'HistoryOutlined',
          label: 'Historial Asistencias',
          path: '/dashboard/attendanceHistory',
          permission: 'canViewAttendanceHistory' as const,
        },
        {
          key: 'employeeControl',
          icon: 'TeamOutlined',
          label: 'Control de Colaboradores',
          path: '/dashboard/employee-control',
          permission: 'canManageCollaborators' as const,
        },
        {
          key: 'vacaciones',
          icon: 'CalendarOutlined',
          label: 'Vacaciones y Permisos',
          path: '/dashboard/vacaciones',
          permission: 'canRequestPermissions' as const,
        },
        {
          key: 'adminVacaciones',
          icon: 'CalendarOutlined',
          label: 'Gestión de Vacaciones',
          path: '/dashboard/admin-vacaciones',
          permission: 'canManageHR' as const,
        },
        {
          key: 'vacacionesSemana',
          icon: 'CalendarOutlined',
          label: 'Ausencias Semanales',
          path: '/dashboard/vacaciones-semana',
          permission: 'canViewWeeklyAbsences' as const,
        },
        {
          key: 'asistenciasEquipo',
          icon: 'TeamOutlined',
          label: 'Asistencias de mi Equipo',
          path: '/dashboard/asistencias-equipo',
          permission: 'canViewTeamAttendance' as const,
        },
      ];

      const filteredItems = allItems.filter(item => hasPermission(item.permission));

      return filteredItems;
    };

    // Información del usuario
    const userInfo = {
      roles,
      displayName: user?.nombre || 'Usuario',
      roleNames: roles.map(role => {
        const roleNames: Record<UserRole, string> = {
          administrador: 'Administrador',
          jefe: 'Jefe',
          recursos_humanos: 'Recursos Humanos',
          editor: 'Editor',
          usuario: 'Usuario',
          usuario_campo: 'Usuario de Campo',
          admin: 'Administrador (Legacy)',
          direc_general: 'Director General'
        };
        return roleNames[role] || role;
      }).join(', ')
    };

    return {
      // Estado
      roles,
      isAdmin,
      userInfo,
      
      // Verificación de permisos
      hasPermission,
      hasRole,
      hasAnyRole,
      
      // Navegación
      canAccessRoute,
      getAccessibleRoutes,
      getMenuItems,
    };
  }, [user]);
};