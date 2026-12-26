import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { I18nProvider } from './i18n';
import { TitleTooltips } from './ui/TitleTooltips';
import './ui/input-modality';
import './styles/global.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <App />
      <TitleTooltips />
    </I18nProvider>
  </React.StrictMode>,
);
