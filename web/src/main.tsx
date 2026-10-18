import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './theme.css';
import App from './App';
import { LangProvider } from './i18n';
import { AuthProvider } from './auth';
import { ThemeProvider } from './themeProvider';
import { CREDIT, guardCredit } from './credit';

/* Developer credit in the browser console — matches the footer tag. */
console.log(
  `%cAdSpyer %c— Developed by ${CREDIT.developer} · ${CREDIT.company} %c— تم التطوير بواسطة عمر عادل`,
  'font: 700 20px/2 Space Grotesk, Inter, sans-serif; color: #3b5bfd;',
  'font: 13px/2 Inter, sans-serif; color: #5b6478;',
  'font: 13px/2 Inter, sans-serif; color: #0e9d8e; direction: rtl;',
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <LangProvider>
        <AuthProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </AuthProvider>
      </LangProvider>
    </ThemeProvider>
  </React.StrictMode>,
);

guardCredit();
