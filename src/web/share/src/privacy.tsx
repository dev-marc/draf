import './styles';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { describePage } from './i18n';
import { PrivacyPage } from './PrivacyPage';

describePage('privacy');

createRoot(document.getElementById('root')!).render(<StrictMode><PrivacyPage /></StrictMode>);
