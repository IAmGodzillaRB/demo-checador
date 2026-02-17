// hooks/useRoleSystem.ts
import { useMemo } from 'react';
import { User, UserRole, ROLE_PERMISSIONS } from '../types/User';

export const useRoleSystem = (user: User | null) => {
  return useMemo(() => {
    // Normalizar roles del usuario
    const getUserRoles = (): UserRole[] => {
      if (!user) return [];
      
      if (Array.isArray(user.roles) && user.roles.length > 0) {
        return user.roles as UserRole[];
      }
      
      // Fallback para compatibilidad
      if (user.roles && typeof user.roles === 'string') {
        return [user.roles as UserRole];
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
        '/dashboard/asistencias-inventarios': 'canViewInventoryAttendance',
        '/dashboard/attendance': 'canVerifyAttendance',
        '/dashboard/asistencia-campo': 'canVerifyFieldAttendance',
        '/dashboard/attendanceHistory': 'canViewAttendanceHistory',
        '/dashboard/jerarquia': 'canManageCollaborators',
        // End users should NOT see permisos/vacaciones for now
        '/dashboard/permisos': 'canManageHR',
        '/dashboard/aprobar-permisos': 'canApprovePermissions', 
        '/dashboard/solicitudes-permisos': 'canApprovePermissions',
        '/dashboard/permisos-aprobados': 'canManageHR',
        '/dashboard/gestion-papeleria': 'canManageHR',
        '/dashboard/rrhh-aprobacion': 'canManageHR',
        '/dashboard/solicitudes-vacaciones': 'canRequestPermissions',
        '/dashboard/vacaciones': 'canManageHR',
        '/dashboard/admin-vacaciones': 'canManageHR',
        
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
      // 🐛 DEBUG: Imprimir información del usuario y permisos
      console.log('🔍 [DEBUG] useRoleSystem - Información del usuario:', {
        user: user?.email,
        roles,
        isAdmin,
        userInfo: userInfo.roleNames
      });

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
          key: 'asistenciasInventarios',
          icon: 'CheckCircleOutlined',
          label: 'Asistencias Inventarios',
          path: '/dashboard/asistencias-inventarios',
          permission: 'canViewInventoryAttendance' as const,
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
          key: 'jerarquia',
          icon: 'TeamOutlined',
          label: 'Control de Colaboradores',
          path: '/dashboard/jerarquia',
          permission: 'canManageCollaborators' as const,
        },
        {
          key: 'permisos',
          icon: 'NotificationOutlined',
          label: 'Mis Permisos',
          path: '/dashboard/permisos',
          permission: 'canManageHR' as const,
        },
        {
          key: 'aprobarPermisos',
          icon: 'CrownOutlined',
          label: 'Aprobar Permisos',
          path: '/dashboard/aprobar-permisos',
          permission: 'canApprovePermissions' as const,
        },
        {
          key: 'rrhhAprobacion',
          icon: 'CrownOutlined',
          label: 'Panel RRHH',
          path: '/dashboard/rrhh-aprobacion',
          permission: 'canManageHR' as const,
        },
        {
          key: 'permisosAprobados',
          icon: 'SettingOutlined',
          label: 'Permisos Aprobados',
          path: '/dashboard/permisos-aprobados',
          permission: 'canManageHR' as const,
        },
        {
          key: 'gestionPapeleria',
          icon: 'SettingOutlined',
          label: 'Gestión Papelería',
          path: '/dashboard/gestion-papeleria',
          permission: 'canManageHR' as const,
        },
        {
          key: 'solicitudesVacaciones',
          icon: 'CalendarOutlined',
          label: 'Vacaciones y Permisos',
          path: '/dashboard/solicitudes-vacaciones',
          permission: 'canRequestPermissions' as const,
        },
        {
          key: 'vacaciones',
          icon: 'CalendarOutlined',
          label: 'Mis Vacaciones',
          path: '/dashboard/vacaciones',
          permission: 'canManageHR' as const,
        },
        {
          key: 'adminVacaciones',
          icon: 'CalendarOutlined',
          label: 'Gestión de Vacaciones',
          path: '/dashboard/admin-vacaciones',
          permission: 'canManageHR' as const,
        },
      ];

      const filteredItems = allItems.filter(item => hasPermission(item.permission));
      
             // 🐛 DEBUG: Imprimir items filtrados
       console.log('🔍 [DEBUG] useRoleSystem - Items del menú filtrados:', {
         totalItems: allItems.length,
         filteredItems: filteredItems.length,
         items: filteredItems.map(item => ({ key: item.key, label: item.label, permission: item.permission })),
         canManageHR: hasPermission('canManageHR'),
         canApprovePermissions: hasPermission('canApprovePermissions')
       });

       // 🐛 DEBUG: Verificar específicamente el Panel RRHH
       const rrhhItem = allItems.find(item => item.key === 'rrhhAprobacion');
       console.log('🔍 [DEBUG] Panel RRHH específico:', {
         existe: !!rrhhItem,
         item: rrhhItem,
         tienePermiso: rrhhItem ? hasPermission(rrhhItem.permission) : false,
         estaEnFiltrados: filteredItems.some(item => item.key === 'rrhhAprobacion')
       });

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
          admin: 'Administrador (Legacy)'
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