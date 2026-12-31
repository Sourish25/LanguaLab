import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/tokens.css';
import './styles/app.css';
import './styles/about-page.css';
import './styles/battle-gamification.css';
import './styles/arena-wheel.css';
import './styles/writing-commons.css';
import './styles/learn-phonetics.css';
import './styles/listening-studio.css';
import './styles/course-planner.css';
import './styles/dictionary.css';
import './styles/study-resources.css';
import './styles/notifications-capsule.css';
import './styles/mobile/index.css';
import './styles/theme-light/index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
