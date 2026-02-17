import React from 'react';
import { Select } from 'antd';

interface PuestoFilterProps {
  puestos: { id: string; nombrePuesto: string }[];
  filtroPuesto: string | undefined;
  setFiltroPuesto: (value: string | undefined) => void;
}

const PuestoFilter: React.FC<PuestoFilterProps> = ({ puestos, filtroPuesto, setFiltroPuesto }) => {
  return (
    <div className="mb-4 max-w-xs">
      <Select
        allowClear
        showSearch
        placeholder="Filtrar por puesto"
        value={filtroPuesto}
        onChange={value => setFiltroPuesto(value)}
        style={{ width: '100%' }}
        optionFilterProp="children"
        filterOption={(input, option) => (option?.label as string).toLowerCase().includes(input.toLowerCase())}
        options={puestos
          .slice()
          .sort((a, b) => a.nombrePuesto.localeCompare(b.nombrePuesto))
          .map(puesto => ({ label: puesto.nombrePuesto, value: puesto.id }))}
      />
    </div>
  );
};

export default PuestoFilter;