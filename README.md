# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Scandinavian Minimal Design System

The app uses Tailwind utilities plus global overrides to keep Ant Design components visually consistent.

### Where the styles live

- `src/styles/design-system.css`

### Reusable utility classes

- **Card**: `card`
- **Primary button**: `btn-primary`
- **Secondary button**: `btn-secondary`
- **Input**: `input`
- **Badge/Tag**: `badge`
- **Antd Table wrapper**: `custom-table`
- **Antd Pagination wrapper**: `custom-pagination`

### Usage rules

- Prefer using the utility classes above for consistent spacing, radius and typography.
- When using Ant Design components, keep layout/spacing in Tailwind (containers, grids, padding) and let `design-system.css` handle the Antd look.
- For tables and pagination, wrap the Antd component with `custom-table` / `custom-pagination` instead of adding per-page overrides.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type aware lint rules:

- Configure the top-level `parserOptions` property like this:

```js
export default tseslint.config({
  languageOptions: {
    // other options...
    parserOptions: {
      project: ['./tsconfig.node.json', './tsconfig.app.json'],
      tsconfigRootDir: import.meta.dirname,
    },
  },
})
```

- Replace `tseslint.configs.recommended` to `tseslint.configs.recommendedTypeChecked` or `tseslint.configs.strictTypeChecked`
- Optionally add `...tseslint.configs.stylisticTypeChecked`
- Install [eslint-plugin-react](https://github.com/jsx-eslint/eslint-plugin-react) and update the config:

```js
// eslint.config.js
import react from 'eslint-plugin-react'

export default tseslint.config({
  // Set the react version
  settings: { react: { version: '18.3' } },
  plugins: {
    // Add the react plugin
    react,
  },
  rules: {
    // other rules...
    // Enable its recommended rules
    ...react.configs.recommended.rules,
    ...react.configs['jsx-runtime'].rules,
  },
})
```
