import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface WeeklyAttendanceChartProps {
  asistenciasSemana: { dia: string, asistencias: number }[];
  loadingGrafica: boolean;
}

const WeeklyAttendanceChart: React.FC<WeeklyAttendanceChartProps> = ({ asistenciasSemana, loadingGrafica }) => {
  return (
    <div className="bg-white rounded-2xl shadow p-4 mb-8">
      <h2 className="text-lg font-bold mb-2 text-blue-900">Asistencias de la semana</h2>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={asistenciasSemana} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="dia" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Bar dataKey="asistencias" fill="#6366f1" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
      {loadingGrafica && <div className="text-center text-blue-500 mt-2">Cargando gráfica...</div>}
    </div>
  );
};

export default WeeklyAttendanceChart;