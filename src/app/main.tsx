import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '../shared/styles/fonts.css';
import '../shared/styles/base.css';
import { App } from './App';
import { FEATURES } from './features';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element.');

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App features={FEATURES} />
    </BrowserRouter>
  </StrictMode>,
);
