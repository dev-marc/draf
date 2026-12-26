import './styles';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { describePage } from './i18n';

describePage('run');

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
