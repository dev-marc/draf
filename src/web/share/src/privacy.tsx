import './styles';
import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivacyPage } from './PrivacyPage';

createRoot(document.getElementById('root')!).render(<StrictMode><PrivacyPage /></StrictMode>);
